import os
from fastapi import FastAPI
from twilio.rest import Client

app = FastAPI()

account_sid = os.environ.get("TWILIO_ACCOUNT_SID", "")
auth_token = os.environ.get("TWILIO_AUTH_TOKEN", "")

client = Client(account_sid, auth_token)


@app.get("/")
def home():
    return {"message": "WhatsApp server is running"}


@app.post("/send-whatsapp")
def send_whatsapp(to: str, message: str):

    msg = client.messages.create(
        from_="whatsapp:+17372508034",
        to=f"whatsapp:{to}",
        body=message
    )

    return {
        "success": True,
        "message_sid": msg.sid
    }