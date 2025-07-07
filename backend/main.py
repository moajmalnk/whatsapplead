import os,threading,shutil
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from urllib.parse import unquote
from sqlalchemy.orm import Session
from typing import List
from contextlib import asynccontextmanager

from database import get_db, engine
import models, schemas, crud, auth
# from schedules import router
# from schedules.scheduler import start_scheduler, stop_scheduler

# from engine.utils import launch_whatsapp_qr,get_qr_image_base64
# from engine.config import SESSION_DIR
# from engine.scraper import WhatsAppScraper

# Create database tables
models.Base.metadata.create_all(bind=engine)

@asynccontextmanager
async def lifespan(app: FastAPI):
    # start_scheduler()
    yield
    # stop_scheduler()
    


app = FastAPI(title="WhatsApp Contact Collector API",lifespan=lifespan)
BASE_MEDIA_DIR = os.path.abspath("listener/media")
# app.mount("/media", StaticFiles(directory="/Users/ashique/Playground/WhatsappLeadCollector/test2/media"), name="media")

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # For production, specify actual origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(auth.router, tags=["auth"], prefix="/auth")
# app.include_router(router.router, tags=["scheduler"], prefix="/jobs")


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
# @app.post("/sessions", response_model=schemas.WhatsAppSession)
# def create_whatsapp_session(request: schemas.SessionCreateRequest,db: Session = Depends(get_db), current_user: schemas.User = Depends(auth.get_current_active_user)):
#     if request.session_id:
#         db_session = crud.get_whatsapp_session(db=db, session_id=request.session_id)
#     else:
#         db_session = crud.create_whatsapp_session(db=db, user_id=current_user.id, name=current_user.full_name)
#     session_name = f"{db_session.id}_{db_session.name.replace(' ', '_')}"
#     threading.Thread(target=launch_whatsapp_qr, args=(session_name, db_session.id)).start()

#     return db_session

@app.get("/sessions", response_model=List[schemas.WhatsAppSession])
def read_whatsapp_sessions(skip: int = 0, limit: int = 100, db: Session = Depends(get_db), current_user: schemas.User = Depends(auth.get_current_active_user)):
    if current_user.role == "owner":
        # Owners can see all sessions
        sessions = crud.get_collaborators_whatsapp_sessions(db=db,phone=current_user.whatsapp_number)
    else:
        # Collaborators can only see their own sessions
        sessions = crud.get_user_whatsapp_sessions(db, user_id=current_user.id)
    return sessions


# @app.get("/sessions/{session_id}/{session_name}/qr", response_model=schemas.QRCodeResponse)
# def get_whatsapp_qrcode(session_id:int,session_name:str,db: Session = Depends(get_db), current_user: schemas.User = Depends(auth.get_current_active_user)):
#     QR_FILE =f"{SESSION_DIR}/{session_id}_{session_name.replace(' ', '_')}/qr_code.png"
#     if os.path.exists(QR_FILE):
#         try:
#             base64_qr = get_qr_image_base64(qr_file_path=QR_FILE)
#             return {"qr_code": base64_qr}
#         except Exception as e:
#             raise HTTPException(status_code=500, detail="enable to provide qr")
#     else:
#         raise HTTPException(status_code=504, detail="enable to provide qr")

@app.get("/sessions/{session_id}/status")
def get_whatsapp_qrcode(session_id:int,db: Session = Depends(get_db)):
    try:
        db_session = crud.get_whatsapp_session(db,session_id=session_id)
        return {"status":db_session.status}
    except Exception as e:
        return {"status": 'auth_failed'}
    
@app.post("/sessions/{session_id}/connect",response_model=schemas.SessionResponse)
async def get_whatsapp_session(session_id:int, db: Session = Depends(get_db)):
    db_session = crud.get_whatsapp_session(db,session_id=session_id) 

    return {
        "name": db_session.name,
        "user_id": db_session.user_id,
        "id": db_session.id,
        "status": db_session.status,
        "user_name": db_session.user.full_name,
        "last_connected": db_session.last_connected,
        "created_at":db_session.created_at,
        "updated_at": db_session.updated_at
    }

@app.delete("/sessions/{session_id}/delete")
async def delete_session(session_id:int, db: Session = Depends(get_db)):
    db_session = crud.delete_whatsapp_session(db,session_id=session_id) 

    # if db_session:
    #     SESSION_PATH =f"{SESSION_DIR}/{session_id}_{db_session.name.replace(' ', '_')}"
    #     if os.path.exists(SESSION_PATH):
    #         shutil.rmtree(SESSION_PATH)
        # return True
    return False


def yeild_contact(contacts):
    return [
        schemas.Contact(
            user=name,
            session=db_contact.session.name, 
            name=db_contact.group_name,
            phone_number=db_contact.from_number,
            whatsapp_id=db_contact.message_id,
            message_time=db_contact.created_at.strftime("%m/%d/%Y, %H:%M:%S")
        ) for db_contact,name in contacts]

@app.get("/contacts/", response_model=List[schemas.Contact])
def read_contacts(skip: int = 0, limit: int = 100, db: Session = Depends(get_db), current_user: schemas.User = Depends(auth.get_current_active_user)):
    if current_user.role == "owner":
        # Owners can see all contacts
        contacts = crud.get_user_contacts_for_onwer(db, current_user.whatsapp_number)
    else:
        # Collaborators can only see contacts they've added
        contacts = crud.get_user_contacts_for_collaborator(db, current_user.id)
    
    return yeild_contact(contacts)

@app.get("/messages/", response_model=List[schemas.Message])
def get_messages(session_id:int, skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    messages = crud.get_session_messages(db, session_id,skip,limit)
    return messages


@app.get("/api/media/{media_path:path}")
def serve_media_file(media_path: str):
    # Decode URL-encoded path and join safely
    if not media_path:
        raise HTTPException(status_code=404, detail="Media file not found")
    safe_path = os.path.abspath(os.path.join(BASE_MEDIA_DIR, unquote(media_path)))

    # Check path stays within media directory
    if not safe_path.startswith(BASE_MEDIA_DIR):
        raise HTTPException(status_code=403, detail="Access denied")

    # Serve the file if it exists
    if not os.path.exists(safe_path):
        raise HTTPException(status_code=404, detail="Media file not found")

    return FileResponse(safe_path)

# @app.delete("/contacts/{contact_id}", response_model=schemas.Contact)
# def delete_contact(contact_id: int, db: Session = Depends(get_db), current_user: schemas.User = Depends(auth.get_current_active_user)):
#     db_contact = crud.get_contact(db, contact_id=contact_id)
#     if not db_contact:
#         raise HTTPException(status_code=404, detail="Contact not found")
    
#     # Only owners can delete any contact, collaborators can only delete their own
#     if current_user.role != "owner" and db_contact.user_id != current_user.id:
#         raise HTTPException(status_code=403, detail="Not enough permissions")
    
#     return crud.delete_contact(db, contact_id=contact_id)