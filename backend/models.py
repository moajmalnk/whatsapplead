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
    status = Column(String, default='disconnected')
    last_connected = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    user = relationship("User", back_populates="whatsapp_sessions")
    contacts = relationship("Contact", back_populates="session", cascade="all, delete-orphan")
    messages = relationship("Message", back_populates="session", cascade="all, delete-orphan")


class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(Integer, ForeignKey("whatsapp_sessions.id"), nullable=False)
    message_id = Column(String, nullable=False)
    from_number = Column(String, nullable=False)
    to_number = Column(String, nullable=False)
    body = Column(Text)
    type = Column(String, nullable=False)
    timestamp = Column(Integer, nullable=False)
    is_group_msg = Column(Boolean, default=False)
    group_name = Column(String)
    sender_name = Column(String)
    media_path = Column(String)
    from_me = Column(Boolean, default=False)
    direction = Column(String, default="received")
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    session = relationship("WhatsAppSession", back_populates="messages", passive_deletes=True)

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
