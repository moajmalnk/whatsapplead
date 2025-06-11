from sqlalchemy import Boolean, Column, ForeignKey, Integer, String, DateTime, Text, Enum, UniqueConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    whatsapp_number = Column(String, unique=True, index=True)
    full_name = Column(String)
    hashed_password = Column(String)
    role = Column(Enum("owner", "collaborator", name="user_roles"), default="collaborator")
    is_active = Column(Boolean, default=True)
    owner_whatsapp_number = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    whatsapp_sessions = relationship("WhatsAppSession", back_populates="user", cascade="all, delete-orphan")
    contacts = relationship("Contact", back_populates="user", cascade="all, delete-orphan")

class WhatsAppSession(Base):
    __tablename__ = "whatsapp_sessions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    name = Column(String, index=True)
    is_active = Column(Boolean, default=True)
    last_connected = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    user = relationship("User", back_populates="whatsapp_sessions")
    contacts = relationship("Contact", back_populates="session", cascade="all, delete-orphan")

class Contact(Base):
    __tablename__ = "contacts"
    __table_args__ = (
        UniqueConstraint('phone_number', 'session_id', name='uix_phone_session'),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    session_id = Column(Integer, ForeignKey("whatsapp_sessions.id", ondelete="SET NULL"), nullable=True)
    name = Column(String, index=True)
    phone_number = Column(String, index=True)
    whatsapp_id = Column(String, index=True, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    user = relationship("User", back_populates="contacts")
    session = relationship("WhatsAppSession", back_populates="contacts", passive_deletes=True)
