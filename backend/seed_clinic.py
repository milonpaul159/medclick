from database import clinics_col

SAMPLE_CLINICS = [
    {
        "clinic_id": "PHC-01",
        "name": "Andal Block Primary Health Centre (BPHC)",
        "type": "Govt PHC",
        "area": "Andal",
        "pin_code": "713321",
        "services": ["fever checkup", "malaria test", "dengue test", "general opd", "maternal care", "vaccination"],
        "consultation_fee": 2,
        "diagnostic_fee_range": "Free - ₹50",
        "schemes": ["Swasthya Sathi", "Ayushman Bharat", "Free Govt OPD"],
        "wait_time_mins": 20,
        "daily_serial_counter": 0
    },
    {
        "clinic_id": "SDH-02",
        "name": "Asansol District Hospital",
        "type": "Govt District Hospital",
        "area": "Asansol",
        "pin_code": "713301",
        "services": ["x-ray", "blood test", "pregnancy scan", "emergency", "specialist opd", "fever checkup", "cardiology"],
        "consultation_fee": 2,
        "diagnostic_fee_range": "Free - ₹100",
        "schemes": ["Swasthya Sathi", "Ayushman Bharat", "Free Govt Diagnostics"],
        "wait_time_mins": 45,
        "daily_serial_counter": 0
    },
    {
        "clinic_id": "PHC-03",
        "name": "Raniganj Rural Hospital (CHC)",
        "type": "Govt CHC",
        "area": "Raniganj",
        "pin_code": "713347",
        "services": ["fever checkup", "blood test", "typhoid test", "general opd", "maternal care", "minor injury"],
        "consultation_fee": 2,
        "diagnostic_fee_range": "Free - ₹40",
        "schemes": ["Swasthya Sathi", "Free Govt OPD"],
        "wait_time_mins": 25,
        "daily_serial_counter": 0
    },
    {
        "clinic_id": "JAK-04",
        "name": "Pradhan Mantri Jan Aushadhi Kendra - Andal",
        "type": "Govt Subsidized Pharmacy",
        "area": "Andal",
        "pin_code": "713321",
        "services": ["generic medicines", "bp check", "sugar test", "fever medicines"],
        "consultation_fee": 0,
        "diagnostic_fee_range": "₹10 - ₹30 (Sugar/BP)",
        "schemes": ["Jan Aushadhi 50%-80% Discount"],
        "wait_time_mins": 5,
        "daily_serial_counter": 0
    }
]

def seed():
    clinics_col.delete_many({})
    clinics_col.insert_many(SAMPLE_CLINICS)
    print(f"Seeded {len(SAMPLE_CLINICS)} healthcare outlets successfully.")

if __name__ == "__main__":
    seed()