import re
import time
import serial
import requests

SERIAL_PORT = "COM7"
BAUD_RATE   = 115200
SERVER_URL  = "https://iot-dashboard-w0hf.onrender.com/api/readings"
API_KEY     = "Sidhu@lechu22"

ser = serial.Serial(SERIAL_PORT, BAUD_RATE, timeout=2)
print(f"Connected to {SERIAL_PORT}. Streaming to {SERVER_URL}...")

while True:
    try:
        line = ser.readline().decode("utf-8", errors="ignore").strip()
        if not line:
            continue

        print("STM32:", line)
        payload = None

        if "No finger detected" in line:
            ir_match = re.search(r"IR=(\d+)", line)
            payload = {
                "finger": False,
                "spo2": None,
                "hr": None,
                "red": 0,
                "ir": int(ir_match.group(1)) if ir_match else 0
            }
        elif line.startswith("SpO2:"):
            spo2_m = re.search(r"SpO2:\s*(\d+)%", line)
            hr_m   = re.search(r"HR:\s*(\d+)\s*BPM", line)
            red_m  = re.search(r"R=(\d+)", line)
            ir_m   = re.search(r"IR=(\d+)", line)

            payload = {
                "finger": True,
                "spo2": int(spo2_m.group(1)) if spo2_m else None,
                "hr": int(hr_m.group(1)) if hr_m else None,
                "red": int(red_m.group(1)) if red_m else 0,
                "ir": int(ir_m.group(1)) if ir_m else 0
            }

        if payload:
            r = requests.post(
                SERVER_URL,
                json=payload,
                headers={"x-api-key": API_KEY},
                timeout=15
            )
            if r.status_code != 200:
                print("Server warning:", r.status_code, r.text)

    except Exception as e:
        print("Retrying after error:", e)
        time.sleep(2)