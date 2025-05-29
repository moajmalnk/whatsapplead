#!/usr/bin/env python3
"""
WhatsApp Web Chat Scraper using Playwright
Scrapes chat messages from WhatsApp Web every 6 hours
"""

import time
import json
import csv
from datetime import datetime, timedelta
from playwright.sync_api import sync_playwright
import schedule
import logging
import os

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('whatsapp_scraper.log'),
        logging.StreamHandler()
    ]
)

_SELECTORS = {
    'qrCode': "canvas[aria-label=\"Scan me!\"]",
    'qrCodePlain': "div[data-ref]",
    'QRReloader': 'div[data-ref] > span > button',
    'mainPage': ".two",
    'chatList': '[data-testid="chat-list"]',
    'messageInput': '[data-testid="compose-text-input"]',
}

class WhatsAppScraper:
    def __init__(self, headless=False, session_dir="sessions"):
        self.browser = None
        self.page = None
        self.headless = headless
        self.session_dir = session_dir
        self.playwright = None
        self.setup_browser()
        
    def setup_browser(self):
        """Setup Playwright Firefox browser with persistent context"""
        try:
            self.playwright = sync_playwright().start()
            
            # Launch persistent context to maintain session
            self.browser = self.playwright.firefox.launch_persistent_context(
                user_data_dir=self.session_dir,
                headless=self.headless,
                viewport={'width': 1280, 'height': 720}
            )
            
            # Get existing page or create new one
            self.page = self.browser.pages[0] if self.browser.pages else self.browser.new_page()
            
            logging.info("Browser setup completed")
            
        except Exception as e:
            logging.error(f"Failed to setup browser: {e}")
            raise
        
    def login_to_whatsapp(self):
        """Navigate to WhatsApp Web and handle login"""
        try:
            self.page.goto("https://web.whatsapp.com")
            logging.info("Navigated to WhatsApp Web")
            
            # Wait for either QR code or chat list to load
            try:
                # Check if already logged in (chat list visible)
                self.page.wait_for_selector("[aria-label='Chat list']", timeout=10000)
                logging.info("Already logged in to WhatsApp Web")
                return True
            except:
                # Need to scan QR code
                logging.info("Please scan the QR code to login...")
                self.page.wait_for_selector("[aria-label='Chat list']", timeout=60000)
                logging.info("Successfully logged in to WhatsApp Web")
                return True
                
        except Exception as e:
            logging.error(f"Failed to login to WhatsApp Web: {e}")
            return False
            
    def get_chat_list(self):
        """Get list of all chats from the sidebar"""
        try:
            # Wait for chat list to load
            self.page.wait_for_selector("[aria-label='Chat list']", timeout=10000)
            
            # Get all chat elements
            chat_elements = self.page.query_selector_all("[aria-label='Chat list'] [role='listitem']")
            
            chats = []
            for i, chat_element in enumerate(chat_elements):
                try:
                    # Extract chat name
                    name_element = chat_element.query_selector("span[title]")
                    if not name_element:
                        continue
                    chat_name = name_element.get_attribute("title")
                    
                    # Extract last message time
                    time_element = chat_element.query_selector("._ak8i")
                    last_message_time = time_element.inner_text() if time_element else ""
                    
                    # Extract unread count if exists
                    unread_count = 0
                    try:
                        unread_element = chat_element.query_selector("span[aria-label*='unread message']")
                        if unread_element:
                            unread_text = unread_element.get_attribute("aria-label")
                            unread_count = int(unread_text.split()[0].replace(',', ''))
                    except (ValueError, AttributeError):
                        pass
                    
                    chats.append({
                        'name': chat_name,
                        'last_message_time': last_message_time,
                        'unread_count': unread_count,
                        'index': i
                    })
                    
                except Exception as e:
                    logging.debug(f"Error processing chat element: {e}")
                    continue
                    
            logging.info(f"Found {len(chats)} chats")
            return chats
            
        except Exception as e:
            logging.error(f"Failed to load chat list: {e}")
            return []
            
    def scrape_chat_messages(self, chat_name, limit_hours=6):
        """Scrape messages from a specific chat within the last N hours"""
        messages = []
        cutoff_time = datetime.now() - timedelta(hours=limit_hours)
        
        try:
            # Wait for messages to load
            self.page.wait_for_selector("[data-testid='conversation-panel-messages']", timeout=10000)
            
            # Scroll to load more messages
            self.scroll_to_load_messages()
            
            # Get all message elements
            message_elements = self.page.query_selector_all("[data-testid='msg-container']")
            
            for msg_element in message_elements:
                try:
                    # Extract message text
                    text_element = msg_element.query_selector("span.selectable-text")
                    if not text_element:
                        continue
                    message_text = text_element.inner_text()
                    
                    # Extract timestamp
                    time_element = msg_element.query_selector("[data-testid='msg-meta'] span")
                    timestamp = time_element.inner_text() if time_element else ""
                    
                    # Extract sender (for group chats)
                    sender = "You"
                    try:
                        sender_element = msg_element.query_selector("[data-testid='msg-meta'] span[color]")
                        if sender_element:
                            sender = sender_element.inner_text()
                    except:
                        # Check if it's an outgoing message
                        if msg_element.query_selector("[data-testid='msg-dblcheck']"):
                            sender = "You"
                    
                    # Check if message is within time limit
                    message_time = self.parse_message_time(timestamp)
                    if message_time and message_time >= cutoff_time:
                        messages.append({
                            'chat_name': chat_name,
                            'sender': sender,
                            'message': message_text,
                            'timestamp': timestamp,
                            'scraped_at': datetime.now().isoformat()
                        })
                    
                except Exception as e:
                    logging.debug(f"Error processing message element: {e}")
                    continue
                    
            logging.info(f"Scraped {len(messages)} messages from {chat_name}")
            return messages
            
        except Exception as e:
            logging.error(f"Failed to load messages for chat: {chat_name} - {e}")
            return []
            
    def scroll_to_load_messages(self):
        """Scroll up to load more messages"""
        try:
            message_container = self.page.query_selector("[data-testid='conversation-panel-messages']")
            if message_container:
                # Scroll up multiple times to load more messages
                for _ in range(5):
                    self.page.evaluate("arguments[0].scrollTop = 0", message_container)
                    time.sleep(1)
                    
        except Exception as e:
            logging.debug(f"Error scrolling messages: {e}")
            
    def parse_message_time(self, timestamp_str):
        """Parse WhatsApp timestamp to datetime object"""
        try:
            # Handle different timestamp formats
            now = datetime.now()
            
            if ":" in timestamp_str:
                # Format: "5:05 pm" or "17:05"
                if "am" in timestamp_str.lower() or "pm" in timestamp_str.lower():
                    time_obj = datetime.strptime(timestamp_str, "%I:%M %p")
                else:
                    time_obj = datetime.strptime(timestamp_str, "%H:%M")
                
                # Assume it's today
                return now.replace(hour=time_obj.hour, minute=time_obj.minute, second=0, microsecond=0)
                
            elif "yesterday" in timestamp_str.lower():
                return now - timedelta(days=1)
                
            else:
                # Try to parse date formats
                for fmt in ["%d/%m/%Y", "%m/%d/%Y", "%Y-%m-%d"]:
                    try:
                        return datetime.strptime(timestamp_str, fmt)
                    except ValueError:
                        continue
                        
        except ValueError:
            pass
            
        return None
        
    def click_chat(self, chat_index):
        """Click on a chat to open it"""
        try:
            chat_elements = self.page.query_selector_all("[aria-label='Chat list'] [role='listitem']")
            if chat_index < len(chat_elements):
                chat_elements[chat_index].click()
                self.page.wait_for_timeout(2000)  # Wait for chat to load
                return True
            return False
        except Exception as e:
            logging.error(f"Failed to click chat: {e}")
            return False
            
    def save_messages_to_json(self, messages, filename=None):
        """Save messages to JSON file"""
        if not filename:
            filename = f"whatsapp_messages_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
            
        with open(filename, 'w', encoding='utf-8') as f:
            json.dump(messages, f, ensure_ascii=False, indent=2)
            
        logging.info(f"Saved {len(messages)} messages to {filename}")
        
    def save_messages_to_csv(self, messages, filename=None):
        """Save messages to CSV file"""
        if not messages:
            return
            
        if not filename:
            filename = f"whatsapp_messages_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"
            
        with open(filename, 'w', newline='', encoding='utf-8') as f:
            writer = csv.DictWriter(f, fieldnames=messages[0].keys())
            writer.writeheader()
            writer.writerows(messages)
            
        logging.info(f"Saved {len(messages)} messages to {filename}")
        
    def scrape_all_chats(self, limit_hours=6, max_chats=None):
        """Scrape messages from all chats"""
        if not self.login_to_whatsapp():
            return []
            
        chats = self.get_chat_list()
        all_messages = []
        
        # Limit number of chats if specified
        if max_chats:
            chats = chats[:max_chats]
            
        for i, chat in enumerate(chats):
            logging.info(f"Scraping chat {i+1}/{len(chats)}: {chat['name']}")
            
            if self.click_chat(chat['index']):
                messages = self.scrape_chat_messages(chat['name'], limit_hours)
                all_messages.extend(messages)
                
            self.page.wait_for_timeout(2000)  # Rate limiting
            
        return all_messages
        
    def run_scraping_job(self):
        """Main scraping job to be run every 6 hours"""
        logging.info("Starting WhatsApp scraping job...")
        
        try:
            messages = self.scrape_all_chats(limit_hours=6)
            
            if messages:
                # Save to both JSON and CSV
                timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
                self.save_messages_to_json(messages, f"whatsapp_messages_{timestamp}.json")
                self.save_messages_to_csv(messages, f"whatsapp_messages_{timestamp}.csv")
                
                logging.info(f"Scraping job completed. Total messages: {len(messages)}")
            else:
                logging.info("No new messages found in the last 6 hours")
                
        except Exception as e:
            logging.error(f"Error during scraping job: {e}")
            
    def close(self):
        """Close the browser"""
        try:
            if self.browser:
                self.browser.close()
            if self.playwright:
                self.playwright.stop()
        except Exception as e:
            logging.error(f"Error closing browser: {e}")
            
def main():
    """Main function to run the scraper"""
    scraper = WhatsAppScraper(headless=False, session_dir="./whatsapp_session")
    
    try:
        # Run immediately on start
        scraper.run_scraping_job()
        
        # Schedule to run every 6 hours
        schedule.every(6).hours.do(scraper.run_scraping_job)
        
        logging.info("Scheduler started. Press Ctrl+C to stop.")
        
        while True:
            schedule.run_pending()
            time.sleep(60)  # Check every minute
            
    except KeyboardInterrupt:
        logging.info("Scraper stopped by user")
    except Exception as e:
        logging.error(f"Unexpected error: {e}")
    finally:
        scraper.close()

if __name__ == "__main__":
    main()