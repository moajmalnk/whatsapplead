from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
import asyncio, os
import logging
from datetime import datetime 

from database import SessionLocal
from engine.scraper import WhatsAppScraper
from crud import get_whatsapp_sessions,bulk_insert_contacts,update_whatsapp_session

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Global scheduler instance
scheduler = AsyncIOScheduler()

async def fetch_contact():
    """Clean up inactive users"""
    logger.info("Running user fetch contact task...")
    
    db = SessionLocal()
    sessions = get_whatsapp_sessions(db)

    for db_session in sessions:
        QR_FILE =f"sessions/{db_session.id}_{db_session.name.replace(' ', '_')}/qr_code.png"
        if not os.path.exists(QR_FILE):
            continue
        scraper = WhatsAppScraper(headless=False, session_dir=f"sessions/{db_session.id}_{db_session.name}")
        try:
            await scraper.setup_browser()
            if not await scraper.login_to_whatsapp(is_qr_wait=False):
                update_whatsapp_session(db=db,session_id=db_session.id,is_active=False)
                return []
            
            logging.info(f"{db_session.id} browser setup done")

            chats = await scraper.get_chat_list(max_num=100,is_dt_convert=True)
            logging.info(f"{db_session.id} chat extracted")
            chats = [
                {
                    'user_id': db_session.user_id,
                    'session_id': db_session.id,
                    'name': chat.get('name'),
                    'phone_number':chat.get('name'),
                    'whatsapp_id':chat.get('conversation_id'),
                    'updated_at':chat.get('last_message_time')
                }
                for chat in chats
            ]
            bulk_insert_contacts(db=db, contacts=chats, session_id= db_session.id)

        except Exception as e:
            logging.error(f"Unexpected error: {e}")
            continue
        finally:
            await scraper.close()
            db.close()
            del scraper

    logger.info("all contacts updated")


def setup_scheduled_jobs():
    """Configure all scheduled jobs"""
    # Clean up users every hour
    scheduler.add_job(
        fetch_contact,
        "interval",
        minutes=14,
        id="user_cleanup",
        next_run_time=datetime.now()
    )
    
    logger.info("Scheduled jobs configured")

def start_scheduler():
    """Start the scheduler"""
    # setup_scheduled_jobs()
    scheduler.start()
    logger.info("Scheduler started")

def stop_scheduler():
    """Stop the scheduler"""
    scheduler.shutdown()
    logger.info("Scheduler stopped")