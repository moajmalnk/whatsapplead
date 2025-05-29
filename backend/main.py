import os,threading,psutil
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from typing import List
import pickle
import time

from selenium import webdriver
from selenium.webdriver.chrome.options import Options

from database import get_db, engine
import models, schemas, crud, auth

from engine.utils import launch_whatsapp_qr,get_qr_image_base64
from engine.config import SESSION_DIR
from engine.scraper import WhatsAppScraper

# Create database tables
models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="WhatsApp Contact Collector API")

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # For production, specify actual origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def save_cookies(driver, filepath: str):
    with open(filepath, "wb") as f:
        pickle.dump(driver.get_cookies(), f)

def load_cookies(driver, filepath: str):
    with open(filepath, "rb") as f:
        cookies = pickle.load(f)
        for cookie in cookies:
            if 'expiry' in cookie:
                del cookie['expiry']  # Chrome may reject cookies with expiry
            driver.add_cookie(cookie)

def launch_whatsapp_with_session(session_name: str, wait_for_qr: bool = False):
    options = Options()
    options.add_argument("--disable-extensions")
    options.add_argument("--headless=new")  # Optional for headless operation
    driver = webdriver.Chrome(options=options)

    driver.get("https://web.whatsapp.com")
    cookie_file = ""

    if os.path.exists(cookie_file) and not wait_for_qr:
        print(f"Loading cookies for session: {session_name}")
        time.sleep(3)  # Let the page load first
        load_cookies(driver, cookie_file)
        driver.refresh()
    else:
        print("Waiting for QR scan...")
        time.sleep(30)  # Allow time for QR scan manually
        save_cookies(driver, cookie_file)
        print("Cookies saved.")

    return driver

def kill_process_using_path(path: str):
    for proc in psutil.process_iter(['pid', 'name', 'cmdline']):
        try:
            if proc.info['cmdline'] and any(path in cmd for cmd in proc.info['cmdline']):
                print(f"Killing process {proc.pid} using {path}")
                proc.kill()
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue

# Include auth router
app.include_router(auth.router, tags=["auth"], prefix="/auth")


@app.get("/users/", response_model=List[schemas.User])
def read_users(skip: int = 0, limit: int = 100, db: Session = Depends(get_db), current_user: schemas.User = Depends(auth.get_current_active_user)):
    # Only owners can list all users
    if current_user.role != "owner":
        raise HTTPException(status_code=403, detail="Not enough permissions")
    users = crud.get_users(db, skip=skip, limit=limit)
    return users

@app.get("/users/me", response_model=schemas.User)
def read_user_me(current_user: schemas.User = Depends(auth.get_current_active_user)):
    return current_user

# WhatsApp session endpoints
@app.post("/sessions", response_model=schemas.WhatsAppSession)
def create_whatsapp_session(db: Session = Depends(get_db), current_user: schemas.User = Depends(auth.get_current_active_user)):
    
    db_session = crud.create_whatsapp_session(db=db, user_id=current_user.id, name=current_user.full_name)
    session_name = f"{db_session.id}_{db_session.name.replace(' ', '_')}"
    threading.Thread(target=launch_whatsapp_qr, args=(session_name, db_session.id)).start()

    return db_session

@app.get("/sessions", response_model=List[schemas.WhatsAppSession])
def read_whatsapp_sessions(skip: int = 0, limit: int = 100, db: Session = Depends(get_db), current_user: schemas.User = Depends(auth.get_current_active_user)):
    if current_user.role == "owner":
        # Owners can see all sessions
        sessions = crud.get_whatsapp_sessions(db, skip=skip, limit=limit)
    else:
        # Collaborators can only see their own sessions
        sessions = crud.get_user_whatsapp_sessions(db, user_id=current_user.id)
    return sessions

@app.get("/sessions/{session_name}/open")
def open_session(session_name: str):
    threading.Thread(target=launch_whatsapp_with_session, args=(session_name, False)).start()
    return {"message": f"Session '{session_name}' opened using cookies."}

@app.get("/sessions/{session_id}/{session_name}/qr", response_model=schemas.QRCodeResponse)
def get_whatsapp_qrcode(session_id:int,session_name:str,db: Session = Depends(get_db), current_user: schemas.User = Depends(auth.get_current_active_user)):
    QR_FILE =f"{SESSION_DIR}/{session_id}_{session_name.replace(' ', '_')}/qr_code.png"
    if os.path.exists(QR_FILE):
        try:
            base64_qr = get_qr_image_base64(qr_file_path=QR_FILE)
            return {"qr_code": base64_qr}
        except Exception as e:
            raise HTTPException(status_code=500, detail="enable to provide qr")
    else:
        raise HTTPException(status_code=504, detail="enable to provide qr")

@app.get("/sessions/{session_id}/status")
def get_whatsapp_qrcode(session_id:int,db: Session = Depends(get_db)):
    try:
        db_session = crud.get_whatsapp_session(db,session_id=session_id)
        return {"status":db_session.is_active}
    except Exception as e:
        return {"status":False}
    
@app.get("/sessions/{session_id}/connect",response_model=List[schemas.Conversation])
async def get_whatsapp_chat(session_id:int, db: Session = Depends(get_db)):
    db_session = crud.get_whatsapp_session(db,session_id=session_id) 

    scraper = WhatsAppScraper(headless=False, session_dir=f"sessions/{db_session.id}_{db_session.name}")
    await scraper.setup_browser()
    chats = await scraper.scrape_all_chats(limit_hours=6)
    return chats
#     return [
#     {
#       "conversation_id": 1,
#       "name": 'ashiq',
#       "description": 'just a dummy description',
#       "messages": [
#         { 'id': 1, "sender": 'other', "text": 'Hello', "timestamp": '10:00 AM' },
#         { 'id': 2, "sender": 'user', "text": 'Hi!', "timestamp": '10:01 AM' }
#       ]
#     },
#     {
#       "conversation_id": 2,
#       "name": 'asna',
#       "description": 'just a dummy description',
#       "messages": [
#         { 'id': 1, "sender": 'other', "text": 'Hello', "timestamp": '10:00 AM' },
#         { 'id': 2, "sender": 'user', "text": 'Hi!', "timestamp": '10:01 AM' }
#       ]
#     }
#   ]
    
# Contact endpoints
@app.post("/contacts/", response_model=schemas.Contact)
def create_contact(contact: schemas.ContactCreate, db: Session = Depends(get_db), current_user: schemas.User = Depends(auth.get_current_active_user)):
    return crud.create_contact(db=db, contact=contact, user_id=current_user.id)

@app.get("/contacts/", response_model=List[schemas.Contact])
def read_contacts(skip: int = 0, limit: int = 100, db: Session = Depends(get_db), current_user: schemas.User = Depends(auth.get_current_active_user)):
    if current_user.role == "owner":
        # Owners can see all contacts
        contacts = crud.get_contacts(db, skip=skip, limit=limit)
    else:
        # Collaborators can only see contacts they've added
        contacts = crud.get_user_contacts(db, user_id=current_user.id)
    return contacts

@app.delete("/contacts/{contact_id}", response_model=schemas.Contact)
def delete_contact(contact_id: int, db: Session = Depends(get_db), current_user: schemas.User = Depends(auth.get_current_active_user)):
    db_contact = crud.get_contact(db, contact_id=contact_id)
    if not db_contact:
        raise HTTPException(status_code=404, detail="Contact not found")
    
    # Only owners can delete any contact, collaborators can only delete their own
    if current_user.role != "owner" and db_contact.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    
    return crud.delete_contact(db, contact_id=contact_id)