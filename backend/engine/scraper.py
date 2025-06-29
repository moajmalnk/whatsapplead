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

def convert_to_timestamp(time_str: str) -> float:
    # Get today's date
    try:
        today = datetime.today().date()
        datetime_str = f"{today} {time_str.strip().lower()}"
        dt = datetime.strptime(datetime_str, "%Y-%m-%d %I:%M %p")
    except Exception as e:
        return False
    return dt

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
        
    async def login_to_whatsapp(self, is_qr_wait= True):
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
                if not is_qr_wait:
                    return False
                # Need to scan QR code
                logging.info("Please scan the QR code to login...")
                await self.page.wait_for_selector("[aria-label='Chat list']", timeout=60000)
                logging.info("Successfully logged in to WhatsApp Web")
                return True
                
        except Exception as e:
            logging.error(f"Failed to login to WhatsApp Web: {e}")
            return False
            
    async def get_chat_list(self,max_num=3,is_dt_convert=False):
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
            for i, chat_element in enumerate(chat_elements[:max_num]):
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
                    if is_dt_convert:
                        last_message_time = convert_to_timestamp(last_message_time)
                        if not last_message_time:
                            continue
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
        """Scrape messages from a specific chat within the last N hours with comprehensive information extraction"""
        messages = []
        cutoff_time = datetime.now() - timedelta(hours=limit_hours)

        try:
            # Wait until messages are rendered
            await self.page.wait_for_selector("[role='row']", timeout=10000)

            # Query all message rows
            message_elements = await self.page.query_selector_all("[role='row']")

            for msg_element in message_elements:
                try:
                    message_data = {
                        'chat_name': chat_name,
                        'sender': 'You',
                        'message': '',
                        'timestamp': '',
                        'message_type': 'chat',
                        'is_outgoing': False,
                        'is_disappearing': False,
                        'is_forwarded': False,
                        'read_status': 'unknown',
                        'reply_to': None,
                        'media_info': {},
                        'contact_info': {},
                        'voice_duration': None,
                        'scraped_at': datetime.now().isoformat()
                    }

                    # 1. Determine message direction (incoming/outgoing)
                    is_outgoing = await msg_element.query_selector(".message-out") is not None
                    message_data['is_outgoing'] = is_outgoing

                    # 2. Check for disappearing message
                    disappearing_element = await msg_element.query_selector("[aria-label*='disappearing message']")
                    message_data['is_disappearing'] = disappearing_element is not None

                    # 3. Check for forwarded message
                    forward_element = await msg_element.query_selector("[data-icon='forward-refreshed']")
                    message_data['is_forwarded'] = forward_element is not None

                    # 4. Extract sender information
                    try:
                        if is_outgoing:
                            message_data['sender'] = 'You'
                        else:
                            # Try to get sender from aria-label
                            sender_element = await msg_element.query_selector("span[aria-label*=':']")
                            if sender_element:
                                aria_label = await sender_element.get_attribute("aria-label")
                                if aria_label and ":" in aria_label:
                                    message_data['sender'] = aria_label.split(":")[0].strip()
                            
                            # Fallback: try data-pre-plain-text
                            if message_data['sender'] == 'You':
                                pretext_element = await msg_element.query_selector("div[data-pre-plain-text]")
                                if pretext_element:
                                    pretext = await pretext_element.get_attribute("data-pre-plain-text")
                                    if pretext and "] " in pretext:
                                        sender_info = pretext.split("] ")[1].split(":")[0]
                                        if sender_info and sender_info != "You":
                                            message_data['sender'] = sender_info
                    except Exception as e:
                        logging.debug(f"Error extracting sender: {e}")

                    # 5. Extract timestamp
                    try:
                        # Try multiple timestamp selectors
                        timestamp_selectors = [
                            "span.x1rg5ohu.x16dsc37",
                            "span[dir='auto']",
                            ".x1c4vz4f .x2lah0s",
                            "[data-pre-plain-text]"
                        ]
                        
                        for selector in timestamp_selectors:
                            time_element = await msg_element.query_selector(selector)
                            if time_element:
                                timestamp = await time_element.inner_text()
                                if timestamp and any(char.isdigit() for char in timestamp):
                                    message_data['timestamp'] = timestamp.strip()
                                    break
                        
                        # Extract from data-pre-plain-text if still empty
                        if not message_data['timestamp']:
                            pretext_element = await msg_element.query_selector("div[data-pre-plain-text]")
                            if pretext_element:
                                pretext = await pretext_element.get_attribute("data-pre-plain-text")
                                if pretext and "[" in pretext and "]" in pretext:
                                    time_part = pretext.split("[")[1].split("]")[0]
                                    message_data['timestamp'] = time_part.strip()
                                    
                    except Exception as e:
                        logging.debug(f"Error extracting timestamp: {e}")

                    # 6. Extract read status (for outgoing messages)
                    if is_outgoing:
                        try:
                            # Look for read indicators
                            if await msg_element.query_selector("[data-icon='msg-dblcheck']"):
                                message_data['read_status'] = 'read'
                            elif await msg_element.query_selector("[data-icon='msg-check']"):
                                message_data['read_status'] = 'delivered'
                            elif await msg_element.query_selector("[data-icon='msg-time']"):
                                message_data['read_status'] = 'sent'
                        except:
                            pass

                    # 7. Detect message type and extract content
                    try:
                        # Voice message
                        voice_element = await msg_element.query_selector("[aria-label='Voice message']")
                        if voice_element:
                            message_data['message_type'] = 'ptt'
                            # Try to extract duration
                            duration_element = await msg_element.query_selector("[aria-valuetext]")
                            if duration_element:
                                duration_text = await duration_element.get_attribute("aria-valuetext")
                                if duration_text and "/" in duration_text:
                                    message_data['voice_duration'] = duration_text.split("/")[1].strip()
                            message_data['message'] = '[Voice Message]'

                        # IMPROVED IMAGE MESSAGE DETECTION
                        elif await self._is_image_message(msg_element):
                            message_data['message_type'] = 'image'
                            
                            # Extract image information
                            image_info = await self._extract_image_info(msg_element)
                            message_data['media_info'] = image_info
                            
                            # Get image caption if exists
                            caption = await self._extract_image_caption(msg_element)
                            message_data['message'] = caption if caption.strip() else '[Image]'

                        # Document/File
                        elif await msg_element.query_selector("[data-icon*='document']") or await msg_element.query_selector("[data-icon*='audio-download']"):
                            message_data['message_type'] = 'document'
                            message_data['message'] = '[Document]'

                        # Contact card
                        elif await msg_element.query_selector("[aria-label*='Contact card']"):
                            message_data['message_type'] = 'vcard'
                            # Try to extract contact name
                            contact_name_element = await msg_element.query_selector(".selectable-text")
                            if contact_name_element:
                                contact_name = await contact_name_element.inner_text()
                                message_data['contact_info'] = {'name': contact_name}
                                message_data['message'] = f'[Contact: {contact_name}]'
                            else:
                                message_data['message'] = '[Contact Card]'

                        # Location
                        elif await msg_element.query_selector("[data-icon*='location']"):
                            message_data['message_type'] = 'location'
                            message_data['message'] = '[Location]'

                        # Sticker
                        elif await msg_element.query_selector("[data-icon*='sticker']"):
                            message_data['message_type'] = 'sticker'
                            message_data['message'] = '[Sticker]'

                        # Regular text message (default)
                        else:
                            # Extract all text content
                            text_elements = await msg_element.query_selector_all("span.selectable-text, .copyable-text .selectable-text")
                            message_text_parts = []
                            
                            for text_el in text_elements:
                                if text_el:
                                    text_content = await text_el.inner_text()
                                    if text_content and text_content.strip():
                                        message_text_parts.append(text_content.strip())
                            
                            message_data['message'] = " ".join(message_text_parts)
                            
                            # If still empty, try broader selectors
                            if not message_data['message'].strip():
                                fallback_selectors = [
                                    ".copyable-text",
                                    "._ao3e",
                                    "[data-pre-plain-text] + * span"
                                ]
                                
                                for selector in fallback_selectors:
                                    elements = await msg_element.query_selector_all(selector)
                                    for el in elements:
                                        text = await el.inner_text()
                                        if text and text.strip() and not any(char.isdigit() and ":" in text for char in text.split()):
                                            message_data['message'] = text.strip()
                                            break
                                    if message_data['message'].strip():
                                        break

                    except Exception as e:
                        logging.debug(f"Error extracting message content: {e}")

                    # 8. Skip if message is empty or just timestamp
                    if not message_data['message'] or not message_data['message'].strip():
                        continue

                    # Filter out pure timestamp messages
                    if message_data['message'].strip() and any(char.isdigit() for char in message_data['message']) and ":" in message_data['message'] and len(message_data['message']) < 15:
                        continue

                    # 9. Check time cutoff
                    try:
                        message_time = self.parse_message_time(message_data['timestamp'])
                        if message_time and message_time < cutoff_time:
                            continue
                    except:
                        # If we can't parse time, include the message
                        pass

                    messages.append(message_data)

                except Exception as e:
                    logging.debug(f"Error processing message element: {e}")
                    continue

            logging.info(f"Scraped {len(messages)} messages from {chat_name}")
            return messages

        except Exception as e:
            logging.error(f"Error scraping messages from {chat_name}: {e}")
            return []

    async def _is_image_message(self, msg_element):
        """Enhanced image detection based on WhatsApp's HTML structure"""
        try:
            # Check for image container with aria-label="Open picture"
            image_container = await msg_element.query_selector('div[aria-label="Open picture"]')
            if image_container:
                return True
            
            # Check for image elements with specific patterns
            image_selectors = [
                'img[src*="media"]',  # Images from media CDN
                'img[src*="blob:"]',  # Blob URLs for images
                'img[src*="data:image"]',  # Base64 encoded images
                'img.x15kfjtz',  # WhatsApp's image class
                'img[alt][draggable="true"]',  # Draggable images with alt text
            ]
            
            for selector in image_selectors:
                if await msg_element.query_selector(selector):
                    return True
            
            # Check if message contains image-related classes
            image_classes = [
                '.x6s0dn4.xaejkm2.x1uuy6ko.x1gfim23',  # Image container classes
                '.x10l6tqk.x1vjfegm.x78zum5.x6s0dn4.xl56j7k'  # Image wrapper classes
            ]
            
            for class_selector in image_classes:
                container = await msg_element.query_selector(class_selector)
                if container:
                    # Verify it contains an image
                    img = await container.query_selector('img')
                    if img:
                        return True
            
            return False
            
        except Exception as e:
            logging.debug(f"Error in image detection: {e}")
            return False

    async def _extract_image_info(self, msg_element):
        """Extract comprehensive image information"""
        image_info = {
            'sources': [],
            'alt_text': '',
            'dimensions': {},
            'thumbnail': '',
            'full_image': ''
        }
        
        try:
            # Find all image elements
            images = await msg_element.query_selector_all('img')
            
            for img in images:
                src = await img.get_attribute('src')
                alt = await img.get_attribute('alt')
                
                if src:
                    image_data = {
                        'src': src,
                        'alt': alt or '',
                        'type': 'unknown'
                    }
                    
                    # Determine image type based on source
                    if 'data:image/jpeg;base64' in src:
                        image_data['type'] = 'thumbnail'
                        image_info['thumbnail'] = src
                    elif 'blob:' in src:
                        image_data['type'] = 'full_image'
                        image_info['full_image'] = src
                    elif 'media' in src:
                        image_data['type'] = 'media_cdn'
                        image_info['full_image'] = src
                    
                    image_info['sources'].append(image_data)
                    
                    # Use the first alt text found
                    if alt and not image_info['alt_text']:
                        image_info['alt_text'] = alt
            
            # Extract dimensions if available
            img_container = await msg_element.query_selector('div[aria-label="Open picture"]')
            if img_container:
                style = await img_container.get_attribute('style')
                if style:
                    # Extract width and height from style
                    import re
                    width_match = re.search(r'width:\s*(\d+(?:\.\d+)?)px', style)
                    height_match = re.search(r'height:\s*(\d+(?:\.\d+)?)px', style)
                    
                    if width_match:
                        image_info['dimensions']['width'] = width_match.group(1)
                    if height_match:
                        image_info['dimensions']['height'] = height_match.group(1)
            
        except Exception as e:
            logging.debug(f"Error extracting image info: {e}")
        
        return image_info

    async def _extract_image_caption(self, msg_element):
        """Extract caption text from image messages"""
        try:
            # Look for caption text in selectable-text spans
            caption_elements = await msg_element.query_selector_all("span.selectable-text")
            caption_parts = []
            
            for element in caption_elements:
                text = await element.inner_text()
                if text and text.strip():
                    # Skip if it's just the alt text or timestamp
                    if not any(time_indicator in text.lower() for time_indicator in ['am', 'pm', ':']):
                        caption_parts.append(text.strip())
            
            # Join all caption parts
            caption = " ".join(caption_parts)
            
            # Clean up caption (remove alt text that might be included)
            if caption:
                image_info = await self._extract_image_info(msg_element)
                alt_text = image_info.get('alt_text', '')
                if alt_text and alt_text in caption:
                    caption = caption.replace(alt_text, '').strip()
            
            return caption
            
        except Exception as e:
            logging.debug(f"Error extracting image caption: {e}")
            return ""

            
            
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
            chat_elements = await self.page.query_selector_all("div[role='listitem'] div[role='button']")
            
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
                await self.page.wait_for_selector("[role='application']", timeout=10000)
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
        if not await self.login_to_whatsapp(is_qr_wait=False):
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
            
        for i, chat in enumerate(chats):
            logging.info(f"Scraping chat {i+1}/{len(chats)}: {chat['name']}")
            
            try:
                if await self.click_chat(chat['conversation_id']):
                    messages = await self.scrape_chat_messages(chat['name'], limit_hours)
                    chats[i]['messages'] = messages
                    successful_scrapes += 1
                    logging.info(f"Successfully scraped {len(messages)} messages from {chat['name']}")
                else:
                    failed_scrapes += 1
                    logging.warning(f"Failed to open chat: {chat['name']}")
                    
            except Exception as e:
                failed_scrapes += 1
                logging.error(f"Error scraping chat {chat['name']}: {e}")
                
            # Rate limiting between chats
            await self.page.wait_for_timeout(2000)
            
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
    scraper = WhatsAppScraper(headless=False, session_dir="sessions/1_dsdnc_s")
    
    try:
        await scraper.setup_browser()
        if not await scraper.login_to_whatsapp():
            return []
        chats = await scraper.scrape_all_chats(max_chats=6)
        print("message",chats)
        # await scraper.run_scraping_job()
        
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


if __name__ == "__main__":
    import asyncio

    scraper = WhatsAppScraper(headless=False, session_dir=f"sessions/1_dsdnc_s")
    asyncio.run(run_async_scraper())
    # print(convert_to_timestamp('8:13 pm'))