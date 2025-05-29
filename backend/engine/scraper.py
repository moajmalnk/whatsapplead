#!/usr/bin/env python3
"""
WhatsApp Web Chat Scraper using Playwright (Async)
Scrapes chat messages from WhatsApp Web every 6 hours
"""

import asyncio
import json
import csv
from datetime import datetime, timedelta
from playwright.async_api import async_playwright
import logging
import os
import re

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
)

class WhatsAppScraper:
    def __init__(self, headless=False, session_dir="./whatsapp_session"):
        self.browser = None
        self.page = None
        self.headless = headless
        self.session_dir = session_dir
        self.playwright = None
        
    async def setup_browser(self):
        """Setup Playwright Firefox browser with persistent context"""
        try:
            self.playwright = await async_playwright().start()
            
            # Launch persistent context to maintain session
            self.browser = await self.playwright.firefox.launch_persistent_context(
                user_data_dir=self.session_dir,
                headless=self.headless,
                viewport={'width': 1280, 'height': 720}
            )
            
            # Get existing page or create new one
            self.page = self.browser.pages[0] if self.browser.pages else await self.browser.new_page()
            
            logging.info("Browser setup completed")
            
        except Exception as e:
            logging.error(f"Failed to setup browser: {e}")
            raise
        
    async def login_to_whatsapp(self):
        """Navigate to WhatsApp Web and handle login"""
        try:
            await self.page.goto("https://web.whatsapp.com")
            logging.info("Navigated to WhatsApp Web")
            
            # Wait for either QR code or chat list to load
            try:
                # Check if already logged in (chat list visible)
                await self.page.wait_for_selector("[aria-label='Chat list']", timeout=10000)
                logging.info("Already logged in to WhatsApp Web")
                return True
            except:
                # Need to scan QR code
                logging.info("Please scan the QR code to login...")
                await self.page.wait_for_selector("[aria-label='Chat list']", timeout=60000)
                logging.info("Successfully logged in to WhatsApp Web")
                return True
                
        except Exception as e:
            logging.error(f"Failed to login to WhatsApp Web: {e}")
            return False
            
    async def get_chat_list(self):
        """Get list of all chats from the sidebar"""
        try:
            # Wait for chat list to load and be stable
            await self.page.wait_for_selector("[aria-label='Chat list']", timeout=10000)
            await self.page.wait_for_timeout(2000)  # Wait for chats to fully load
            
            # Get all chat elements with more specific selector
            chat_elements = await self.page.query_selector_all("[aria-label='Chat list'] [role='listitem']")
            
            if not chat_elements:
                logging.warning("No chat elements found, trying alternative selector...")
                # Alternative selector
                chat_elements = await self.page.query_selector_all("[data-testid='chat-list'] [role='listitem']")
            
            chats = []
            for i, chat_element in enumerate(chat_elements):
                try:
                    # Check if element is visible
                    if not await chat_element.is_visible():
                        continue
                    
                    # Extract chat name - try multiple selectors
                    chat_name = None
                    name_selectors = [
                        "span[title]", 
                        "[data-testid='cell-frame-title'] span",
                        "._ak8l span",
                        "span[dir='auto'][title]"
                    ]
                    
                    for selector in name_selectors:
                        name_element = await chat_element.query_selector(selector)
                        if name_element:
                            chat_name = await name_element.get_attribute("title") or await name_element.inner_text()
                            if chat_name:
                                break
                    
                    if not chat_name:
                        logging.debug(f"Could not extract name for chat {i}")
                        continue
                    
                    # Extract last message time
                    last_message_time = ""
                    time_selectors = ["._ak8i", "[data-testid='last-msg-time']", "._ak8k"]
                    for selector in time_selectors:
                        time_element = await chat_element.query_selector(selector)
                        if time_element:
                            last_message_time = await time_element.inner_text()
                            break
                    
                    # Extract unread count if exists
                    unread_count = 0
                    try:
                        unread_selectors = [
                            "span[aria-label*='unread message']",
                            "[data-testid='unread-count']"
                        ]
                        for selector in unread_selectors:
                            unread_element = await chat_element.query_selector(selector)
                            if unread_element:
                                unread_text = await unread_element.get_attribute("aria-label") or await unread_element.inner_text()
                                if unread_text:
                                    # Extract number from text
                                    numbers = re.findall(r'\d+', unread_text.replace(',', ''))
                                    if numbers:
                                        unread_count = int(numbers[0])
                                break
                    except (ValueError, AttributeError):
                        pass
                    
                    chats.append({
                        'name': chat_name,
                        'last_message_time': last_message_time,
                        'unread_count': unread_count,
                        'conversation_id': i,
                        'messages': []
                    })
                    
                except Exception as e:
                    logging.debug(f"Error processing chat element {i}: {e}")
                    continue
                    
            logging.info(f"Found {len(chats)} chats")
            return chats
            
        except Exception as e:
            logging.error(f"Failed to load chat list: {e}")
            return []
            
    async def scrape_chat_messages(self, chat_name, limit_hours=6):
        """Scrape messages from a specific chat within the last N hours"""
        messages = []
        cutoff_time = datetime.now() - timedelta(hours=limit_hours)
        
        try:
            # Wait for messages to load
            await self.page.wait_for_selector("[data-testid='conversation-panel-messages']", timeout=10000)
            
            # Scroll to load more messages
            await self.scroll_to_load_messages()
            
            # Get all message elements
            message_elements = await self.page.query_selector_all("[data-testid='msg-container']")
            
            for msg_element in message_elements:
                try:
                    # Extract message text
                    text_element = await msg_element.query_selector("span.selectable-text")
                    if not text_element:
                        continue
                    message_text = await text_element.inner_text()
                    
                    # Extract timestamp
                    time_element = await msg_element.query_selector("[data-testid='msg-meta'] span")
                    timestamp = await time_element.inner_text() if time_element else ""
                    
                    # Extract sender (for group chats)
                    sender = "You"
                    try:
                        sender_element = await msg_element.query_selector("[data-testid='msg-meta'] span[color]")
                        if sender_element:
                            sender = await sender_element.inner_text()
                    except:
                        # Check if it's an outgoing message
                        if await msg_element.query_selector("[data-testid='msg-dblcheck']"):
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
            
    async def scroll_to_load_messages(self):
        """Scroll up to load more messages"""
        try:
            message_container = await self.page.query_selector("[data-testid='conversation-panel-messages']")
            if message_container:
                # Scroll up multiple times to load more messages
                for _ in range(5):
                    await self.page.evaluate("arguments[0].scrollTop = 0", message_container)
                    await asyncio.sleep(1)
                    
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
        
    async def click_chat(self, chat_index):
        """Click on a chat to open it"""
        try:
            # Wait for chat list to be stable
            await self.page.wait_for_selector("[aria-label='Chat list']", state="visible", timeout=10000)
            await self.page.wait_for_timeout(1000)  # Additional wait for stability
            
            # Get chat elements using more specific selector
            chat_elements = await self.page.query_selector_all("[aria-label='Chat list'] [role='listitem']")
            
            if chat_index >= len(chat_elements):
                logging.error(f"Chat index {chat_index} out of range (found {len(chat_elements)} chats)")
                return False
            
            chat_element = chat_elements[chat_index]
            
            # Multiple approaches to click the chat
            try:
                # Method 1: Wait for element to be stable and click
                await self.page.wait_for_timeout(500)
                await chat_element.click(timeout=5000, force=False)
                logging.info(f"Successfully clicked chat at index {chat_index}")
                
            except Exception as e1:
                logging.warning(f"Method 1 failed: {e1}. Trying alternative methods...")
                
                try:
                    # Method 2: Force click
                    await chat_element.click(force=True, timeout=5000)
                    logging.info(f"Successfully force-clicked chat at index {chat_index}")
                    
                except Exception as e2:
                    logging.warning(f"Method 2 failed: {e2}. Trying JavaScript click...")
                    
                    try:
                        # Method 3: JavaScript click
                        await self.page.evaluate("arguments[0].click()", chat_element)
                        logging.info(f"Successfully JS-clicked chat at index {chat_index}")
                        
                    except Exception as e3:
                        logging.warning(f"Method 3 failed: {e3}. Trying coordinate click...")
                        
                        try:
                            # Method 4: Click by coordinates
                            box = await chat_element.bounding_box()
                            if box:
                                x = box['x'] + box['width'] / 2
                                y = box['y'] + box['height'] / 2
                                await self.page.mouse.click(x, y)
                                logging.info(f"Successfully coordinate-clicked chat at index {chat_index}")
                            else:
                                raise Exception("Could not get bounding box")
                                
                        except Exception as e4:
                            logging.error(f"All click methods failed for chat {chat_index}: {e4}")
                            return False
            
            # Wait for chat to load and verify it opened
            try:
                # Wait for conversation panel to load
                await self.page.wait_for_selector("[data-testid='conversation-panel-messages']", timeout=10000)
                await self.page.wait_for_timeout(2000)  # Additional wait for messages to load
                return True
                
            except Exception as e:
                logging.error(f"Chat didn't load properly after clicking: {e}")
                return False
                
        except Exception as e:
            logging.error(f"Failed to click chat: {e}")
            return False
            
    async def save_messages_to_json(self, messages, filename=None):
        """Save messages to JSON file"""
        if not filename:
            filename = f"whatsapp_messages_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
            
        with open(filename, 'w', encoding='utf-8') as f:
            json.dump(messages, f, ensure_ascii=False, indent=2)
            
        logging.info(f"Saved {len(messages)} messages to {filename}")
        
    async def save_messages_to_csv(self, messages, filename=None):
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
        
    async def scrape_all_chats(self, limit_hours=6, max_chats=None):
        """Scrape messages from all chats"""
        if not await self.login_to_whatsapp():
            return []
            
        chats = await self.get_chat_list()
        if not chats:
            logging.warning("No chats found to scrape")
            return []
            
        all_messages = []
        
        # Limit number of chats if specified
        if max_chats:
            chats = chats[:max_chats]
            
        successful_scrapes = 0
        failed_scrapes = 0
            
        # for i, chat in enumerate(chats):
        #     logging.info(f"Scraping chat {i+1}/{len(chats)}: {chat['name']}")
            
        #     try:
        #         if await self.click_chat(chat['index']):
        #             messages = await self.scrape_chat_messages(chat['name'], limit_hours)
        #             all_messages.extend(messages)
        #             successful_scrapes += 1
        #             logging.info(f"Successfully scraped {len(messages)} messages from {chat['name']}")
        #         else:
        #             failed_scrapes += 1
        #             logging.warning(f"Failed to open chat: {chat['name']}")
                    
        #     except Exception as e:
        #         failed_scrapes += 1
        #         logging.error(f"Error scraping chat {chat['name']}: {e}")
                
        #     # Rate limiting between chats
        #     await self.page.wait_for_timeout(2000)
            
        logging.info(f"Scraping completed. Success: {successful_scrapes}, Failed: {failed_scrapes}, Total messages: {len(all_messages)}")
        return chats
        
    async def run_scraping_job(self):
        """Main scraping job to be run every 6 hours"""
        logging.info("Starting WhatsApp scraping job...")
        
        try:
            # Setup browser if not already done
            if not self.browser:
                await self.setup_browser()
                
            messages = await self.scrape_all_chats(limit_hours=6)
            
            if messages:
                # Save to both JSON and CSV
                timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
                await self.save_messages_to_json(messages, f"whatsapp_messages_{timestamp}.json")
                await self.save_messages_to_csv(messages, f"whatsapp_messages_{timestamp}.csv")
                
                logging.info(f"Scraping job completed. Total messages: {len(messages)}")
            else:
                logging.info("No new messages found in the last 6 hours")
                
        except Exception as e:
            logging.error(f"Error during scraping job: {e}")
            
    async def close(self):
        """Close the browser"""
        try:
            if self.browser:
                await self.browser.close()
            if self.playwright:
                await self.playwright.stop()
        except Exception as e:
            logging.error(f"Error closing browser: {e}")

# Async wrapper for the scraping job
async def run_async_scraper():
    """Run the async scraper"""
    scraper = WhatsAppScraper(headless=False, session_dir="./whatsapp_session")
    
    try:
        await scraper.setup_browser()
        await scraper.run_scraping_job()
        
    except KeyboardInterrupt:
        logging.info("Scraper stopped by user")
    except Exception as e:
        logging.error(f"Unexpected error: {e}")
    finally:
        await scraper.close()

# Scheduler wrapper function
def scheduled_scraper_job():
    """Wrapper to run async scraper from scheduler"""
    asyncio.run(run_async_scraper())
