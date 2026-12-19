import os
from typing import Literal
from google import genai
from pydantic import BaseModel, Field
from dotenv import load_dotenv

load_dotenv()

client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

class TriageResult(BaseModel):
    detected_language: Literal["en", "hi", "bn"] = Field(description="Language of the patient")
    action_type: Literal["diagnostic_test", "clinic_visit", "emergency", "pharmacy"] = Field(
        description="Whether the patient needs a test, doctor visit, emergency care, or pharmacy"
    )
    recommended_service: str = Field(description="Short name of test or checkup needed, e.g., 'malaria test' or 'general opd'")
    recommended_clinic_id: str = Field(description="The clinic_id from the provided list that best matches area and need")
    spoken_reply: str = Field(
        description="Warm, simple, 2-3 sentence reply in the patient's detected language. Mention the recommended action, nearest govt outlet name, fee, and ask if they want to book a serial number."
    )

def analyze_patient_problem(problem_text: str, area: str, available_clinics: list[dict]) -> TriageResult:
    clinic_summary = "\n".join([
        f"- ID: {c['clinic_id']} | Name: {c['name']} | Area: {c['area']} | "
        f"Services: {', '.join(c['services'])} | OPD Fee: ₹{c['consultation_fee']} | "
        f"Tests: {c['diagnostic_fee_range']}"
        for c in available_clinics
    ])

    prompt = f"""
You are a rural healthcare navigator AI for underserved communities in India.
A patient called or messaged with their health problem.
Do NOT prescribe prescription drugs. Only suggest whether they need a diagnostic test, a clinic visit, or emergency care, and match them to the best nearby government outlet from the list below.

Patient Area: {area}
Patient Message: "{problem_text}"

Available Healthcare Outlets:
{clinic_summary}

Respond strictly in the patient's language (English, Hindi, or Bengali) inside `spoken_reply`, keeping it clear and jargon-free so it sounds natural over a phone call or WhatsApp voice note.
"""

    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=prompt,
        config={
            "response_mime_type": "application/json",
            "response_json_schema": TriageResult.model_json_schema(),
        },
    )
    return TriageResult.model_validate_json(response.text)