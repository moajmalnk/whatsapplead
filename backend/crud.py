from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime

import models, schemas

# User CRUD operations
def get_user(db: Session, user_id: int):
    return db.query(models.User).filter(models.User.id == user_id).first()

def get_user_by_number(db: Session, whatsapp_number: int):
    return db.query(models.User).filter(models.User.whatsapp_number == whatsapp_number).first()

def get_users(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.User).offset(skip).limit(limit).all() # need change

def create_user(db: Session, user: schemas.UserCreate):
    fake_hashed_password = user.password + "_notreallyhashed"
    db_user = models.User(whatsapp_number=user.whatsapp_number, full_name=user.full_name, role=user.role, hashed_password=fake_hashed_password)
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user

def create_user_with_hashed_password(db: Session, user: schemas.UserCreate, hashed_password: str):
    db_user = models.User(whatsapp_number=user.whatsapp_number, full_name=user.full_name, role=user.role,owner_whatsapp_number=user.owner_whatsapp_number, hashed_password=hashed_password)
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user

def get_collaborators(db: Session,owner_phone: str):
    return db.query(models.User).filter(models.User.owner_whatsapp_number == owner_phone).all()

# WhatsApp Session CRUD operations
def get_whatsapp_session(db: Session, session_id: int):
    return db.query(models.WhatsAppSession).filter(models.WhatsAppSession.id == session_id).first()

def get_whatsapp_sessions(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.WhatsAppSession).filter(models.WhatsAppSession.status== 'connected').offset(skip).limit(limit).all()

def get_user_whatsapp_sessions(db: Session, user_id: int):
    return db.query(models.WhatsAppSession).filter(models.WhatsAppSession.user_id == user_id).all()

def get_collaborators_whatsapp_sessions(db: Session, phone: str):
    return db.query(models.WhatsAppSession).join(models.User).filter(models.User.owner_whatsapp_number == phone).all()

def create_whatsapp_session(db: Session, user_id: int, name: str):
    db_session = models.WhatsAppSession(
        user_id=user_id,
        name=name.replace(' ', '_'),
        last_connected=datetime.now(),
        is_active=False
    )
    db.add(db_session)
    db.commit()
    db.refresh(db_session)
    return db_session

def update_whatsapp_session(db: Session, session_id: int,is_active=True):
    db_session = get_whatsapp_session(db, session_id=session_id)
    if db_session:
        db_session.is_active = is_active
        db_session.last_connected = datetime.now()
        db.commit()
        db.refresh(db_session)
    return db_session

def delete_whatsapp_session(db: Session, session_id:int):
    try:
        db_session = get_whatsapp_session(db, session_id=session_id)
        if db_session:
            db.delete(db_session)
            db.commit()
        return db_session
    except:
        return False

def get_session_contacts(db: Session, session_id: int):
    return db.query(models.Contact).filter(models.Contact.session_id == session_id).all()

def get_contact(db: Session, contact_id: int):
    return db.query(models.Contact).filter(models.Contact.id == contact_id).first()

def get_contacts(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.Contact).order_by(models.Contact.updated_at.desc()).offset(skip).limit(limit).all()

def get_user_contacts_for_onwer(db: Session, owner_phone: str):
    users = get_collaborators(db=db,owner_phone=owner_phone)
    user_ids = [user.id for user in users]
    messages =  (db.query(models.Message, models.User.full_name)
            .join(models.WhatsAppSession, models.Message.session_id == models.WhatsAppSession.id)
            .join(models.User, models.WhatsAppSession.user_id == models.User.id)
            .filter(models.WhatsAppSession.user_id.in_(user_ids))
            .filter(models.Message.is_group_msg == False)
            .filter(models.Message.from_me == False)
            .distinct(models.Message.from_number)
            .order_by(models.Message.from_number, models.Message.created_at.desc())
            .all())
    
    unique_contacts = {}
    for message, full_name in messages:
        if message.from_number not in unique_contacts:
            unique_contacts[message.from_number] = [message,full_name]

    return list(unique_contacts.values())

# def get_user_contacts_for_collaburator(db: Session, user_id:str):
#     return (db.query(models.Message)
#         .filter(models.Message.is_group_msg == False)
#         .filter(models.Message.from_me == False)
#         .distinct(models.Message.from_number)
#         .join(models.WhatsAppSession)
#         .filter(models.WhatsAppSession.user_id == user_id)
#         .order_by(models.Message.from_number, models.Message.created_at.desc())
#         .all())
def get_user_contacts_for_collaborator(db: Session, user_id: str):
    # Fetch all relevant messages along with the user full_name
    results = (
        db.query(models.Message, models.User.full_name)
            .join(models.WhatsAppSession, models.Message.session_id == models.WhatsAppSession.id)
            .join(models.User, models.WhatsAppSession.user_id == models.User.id)
            .filter(models.WhatsAppSession.user_id == user_id)
            .filter(models.Message.is_group_msg == False)
            .filter(models.Message.from_me == False)
            .order_by(models.Message.created_at.desc())  # Latest messages first
            .all()
    )

    # Extract unique contacts based on from_number
    unique_contacts = {}
    for message, full_name in results:
        if message.from_number not in unique_contacts:
            unique_contacts[message.from_number] = [message, full_name]

    return list(unique_contacts.values())


def create_contact(db: Session, contact: schemas.ContactCreate, user_id: int):
    db_contact = models.Contact(
        user_id=user_id,
        session_id=contact.session_id,
        name=contact.name,
        phone_number=contact.phone_number,
        whatsapp_id=contact.whatsapp_id,
        updated_at=contact.updated_at
    )
    db.add(db_contact)
    db.commit()
    db.refresh(db_contact)
    return db_contact

def delete_contact(db: Session, contact_id: int):
    db_contact = get_contact(db, contact_id=contact_id)
    if db_contact:
        db.delete(db_contact)
        db.commit()
    return db_contact

def get_existing_session_contacts(db: Session, session_id: int, phones:List):
    results = db.query(models.Contact.phone_number).filter(models.Contact.session_id == session_id, models.Contact.phone_number.in_(phones)).all()
    return [r[0] for r in results]

def bulk_insert_contacts(db: Session, contacts: List[schemas.ContactCreate], session_id: int):
    # Step 1: Get all (phone_number, session_id) in incoming batch
    phones = [c.get('phone_number') for c in contacts]
    existing_contact = get_existing_session_contacts(db,session_id,phones)

    # Step 3: Filter out duplicates
    new_contacts = [
        models.Contact(
            user_id=c.get('user_id'),
            name=c.get('name'),
            session_id=c.get('session_id'),
            phone_number=c.get('phone_number'),
            whatsapp_id=c.get('whatsapp_id'),
            updated_at=c.get('updated_at')
        )
        for c in contacts
        if c.get('phone_number') not in existing_contact
    ]
    
    # Step 4: Bulk insert
    if new_contacts:
        db.bulk_save_objects(new_contacts)
        db.commit()

    return new_contacts

from sqlalchemy import func
def get_session_messages(db: Session,session_id: int, skip: int = 0, limit: int = 500):
    return (
        db.query(models.Message)
        .filter(models.Message.session_id == session_id)
        .order_by(func.datetime(models.Message.created_at).desc())
        .offset(skip).limit(limit).all()
    )
    # return db.query(models.Message).filter(models.Message.session_id == session_id).order_by(models.Message.created_at.desc()).offset(skip).limit(limit).all()