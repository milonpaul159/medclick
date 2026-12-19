import os
import jwt
from datetime import datetime, timezone, timedelta
from fastapi import FastAPI, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from database import supabase
from ai_agent import analyze_patient_problem

app = FastAPI(title="Omnichannel Care Navigator API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

ON_CALL_DOCTOR_PHONE = os.getenv("ON_CALL_DOCTOR_PHONE", "+919876543210")
JWT_SECRET = os.getenv("JWT_SECRET", "care_navigator_super_secret_key_2026")
JWT_ALGORITHM = "HS256"
ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "admin")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "asha123")

security = HTTPBearer()

class AdminLoginRequest(BaseModel):
    username: str
    password: str

def verify_admin_token(credentials: HTTPAuthorizationCredentials = Depends(security)):
    token = credentials.credentials
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Session expired. Please log in again.")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid authentication token.")

# --- Request Schemas ---
class TriageRequest(BaseModel):
    phone: str
    area: str = "Andal"
    problem_text: str
    channel: str = "voice_call"

class BookingRequest(BaseModel):
    phone: str
    patient_name: str = "Guest Patient"
    clinic_id: str
    service: str
    symptoms: str
    language: str = "bn"
    channel: str = "voice_call"

class FollowUpResponse(BaseModel):
    is_cured: bool
    patient_note: str = ""

# --- Endpoints ---
@app.post("/admin/login")
def admin_login(req: AdminLoginRequest):
    if req.username != ADMIN_USERNAME or req.password != ADMIN_PASSWORD:
        raise HTTPException(status_code=401, detail="Invalid username or password")

    payload = {
        "sub": req.username,
        "role": "asha_admin",
        "exp": datetime.now(timezone.utc) + timedelta(hours=12),
    }
    token = jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)
    return {"access_token": token, "token_type": "bearer", "username": req.username}
@app.get("/clinics")
def get_clinics():
    res = supabase.table("clinics").select("*").execute()
    return res.data

@app.post("/triage")
def triage_patient(req: TriageRequest):
    clinics = supabase.table("clinics").select("*").execute().data
    if not clinics:
        raise HTTPException(status_code=500, detail="No clinics found in Supabase.")

    result = analyze_patient_problem(req.problem_text, req.area, clinics)
    matched_clinic = next((c for c in clinics if c["clinic_id"] == result.recommended_clinic_id), clinics[0])

    return {
        "triage": result.model_dump(),
        "recommended_clinic": matched_clinic,
    }

@app.post("/book")
def book_appointment(req: BookingRequest):
    clinic_res = supabase.table("clinics").select("*").eq("clinic_id", req.clinic_id).execute()
    if not clinic_res.data:
        raise HTTPException(status_code=404, detail="Clinic not found")

    clinic = clinic_res.data[0]
    new_serial_num = (clinic.get("daily_serial_counter") or 0) + 1
    serial_code = f"{req.clinic_id}-{new_serial_num:03d}"

    # Increment counter in Supabase
    supabase.table("clinics").update({"daily_serial_counter": new_serial_num}).eq("clinic_id", req.clinic_id).execute()

    booking_doc = {
        "serial_no": serial_code,
        "phone": req.phone,
        "patient_name": req.patient_name,
        "clinic_id": req.clinic_id,
        "clinic_name": clinic["name"],
        "service": req.service,
        "symptoms": req.symptoms,
        "consultation_fee": clinic["consultation_fee"],
        "language": req.language,
        "channel": req.channel,
        "status": "BOOKED",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    supabase.table("bookings").insert(booking_doc).execute()

    return {
        "message": f"Appointment confirmed! Your serial number is {serial_code} at {clinic['name']}. Fee: ₹{clinic['consultation_fee']}.",
        "booking": booking_doc,
    }

@app.get("/bookings")
def list_bookings():
    res = supabase.table("bookings").select("*").order("created_at", desc=True).execute()
    return res.data

@app.patch("/bookings/{serial_no}/complete")
def mark_checkup_done(serial_no: str, admin: dict = Depends(verify_admin_token)):
    res = (
        supabase.table("bookings")
        .update({"status": "CHECKUP_DONE", "completed_at": datetime.now(timezone.utc).isoformat()})
        .eq("serial_no", serial_no)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="Booking not found")

    booking = res.data[0]
    followup_doc = {
        "serial_no": serial_no,
        "phone": booking["phone"],
        "channel": booking["channel"],
        "status": "FOLLOWUP_TRIGGERED",
        "prompt": f"Hello {booking['patient_name']}, this is a follow-up from {booking['clinic_name']}. Are you feeling cured now? Reply YES or NO.",
    }
    supabase.table("followups").insert(followup_doc).execute()

    return {
        "message": "Checkup marked done. Follow-up call/message queued.",
        "booking": booking,
        "followup": followup_doc,
    }

@app.post("/bookings/{serial_no}/followup")
def handle_followup_reply(serial_no: str, req: FollowUpResponse):
    res = supabase.table("bookings").select("*").eq("serial_no", serial_no).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Booking not found")

    booking = res.data[0]

    if req.is_cured:
        supabase.table("bookings").update({"status": "CURED"}).eq("serial_no", serial_no).execute()
        return {
            "status": "CURED",
            "action": "Case closed. Glad you are feeling better!",
        }
    else:
        supabase.table("bookings").update(
            {"status": "ESCALATED_TO_DOCTOR", "escalation_note": req.patient_note}
        ).eq("serial_no", serial_no).execute()
        return {
            "status": "ESCALATED_TO_DOCTOR",
            "action": "BRIDGING_CALL_TO_DOCTOR",
            "patient_phone": booking["phone"],
            "doctor_phone": ON_CALL_DOCTOR_PHONE,
            "message": f"Patient not cured. Connecting {booking['phone']} directly to on-call doctor ({ON_CALL_DOCTOR_PHONE}).",
        }