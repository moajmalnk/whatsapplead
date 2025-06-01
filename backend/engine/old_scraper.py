import asyncio
import datetime
from playwright.async_api import async_playwright, TimeoutError

class WhatsAppScraper:
    """A class to scrape WhatsApp Web messages using Playwright's async API."""
    
    def __init__(self, headless=False):
        """Initialize the WhatsApp scraper.
        
        Args:
            headless (bool): Whether to run the browser in headless mode.
        """
        self.headless = headless
        self.browser = None
        self.context = None
        self.page = None
    
    async def __aenter__(self):
        """Set up the browser when entering the context manager."""
        await self.start()
        return self
    
    async def __aexit__(self, exc_type, exc_val, exc_tb):
        """Close the browser when exiting the context manager."""
        await self.close()
    
    async def start(self):
        """Start the browser and navigate to WhatsApp Web."""
        playwright = await async_playwright().start()
        self.browser = await playwright.chromium.launch(headless=self.headless)
        self.context = await self.browser.new_context()
        self.page = await self.context.new_page()
        
        # Navigate to WhatsApp Web
        await self.page.goto("https://web.whatsapp.com/")
        print("Please scan the QR code to log in to WhatsApp Web...")
        
        # Wait for the main interface to load after QR code scan
        try:
            await self.page.wait_for_selector("[aria-label='Chat list']", timeout=120000)
            print("Successfully logged in to WhatsApp Web!")
        except TimeoutError:
            print("Login timeout: Please scan the QR code within 2 minutes")
            raise
    
    async def close(self):
        """Close the browser and clean up resources."""
        if self.browser:
            await self.browser.close()
            self.browser = None
            self.context = None
            self.page = None
    
    async def get_first_five_chats(self):
        """Get the first 5 available chats.
        
        Returns:
            list: A list of chat names that were successfully processed.
        """
        processed_chats = []
        try:
            # Wait for chat list to load
            await self.page.wait_for_selector('[aria-label="cell-frame-title"]', timeout=10000)
            await asyncio.sleep(2)  # Give time for all chats to load
            
            # Get all chat elements
            chat_elements = await self.page.query_selector_all('[aria-label="cell-frame-title"]')
            
            # Process first 5 chats
            for i, chat_element in enumerate(chat_elements[:5]):
                try:
                    # Get chat name
                    chat_name = await chat_element.text_content()
                    print(f"\nProcessing chat {i+1}: {chat_name}")
                    
                    # Click on the chat
                    await chat_element.click()
                    await asyncio.sleep(2)  # Wait for chat to load
                    
                    # Get messages
                    messages = await self.get_messages_from_last_hours(hours=6)
                    
                    # Display messages
                    print(f"Found {len(messages)} messages from the last 6 hours:")
                    for j, msg in enumerate(messages, 1):
                        direction = "Sent" if msg["is_outgoing"] else "Received"
                        print(f"{j}. [{msg['time_str']}] {direction}: {msg['text']}")
                    
                    processed_chats.append(chat_name)
                    
                except Exception as e:
                    print(f"Error processing chat {chat_name}: {e}")
                    continue
            
        except Exception as e:
            print(f"Error getting chats: {e}")
        
        return processed_chats
    
    async def get_messages_from_last_hours(self, hours=6):
        """Get messages from the last specified hours.
        
        Args:
            hours (int): Number of hours to look back for messages.
            
        Returns:
            list: A list of dictionaries containing message data.
        """
        messages = []
        try:
            # Calculate the cutoff time
            cutoff_time = datetime.datetime.now() - datetime.timedelta(hours=hours)
            
            # Wait for messages container
            await self.page.wait_for_selector('[data-testid="conversation-panel-body"]', timeout=5000)
            
            # Scroll up to load more messages
            chat_container = await self.page.query_selector('[data-testid="conversation-panel-body"]')
            if chat_container:
                for _ in range(10):
                    await chat_container.evaluate('element => { element.scrollTop = element.scrollTop - 1000; }')
                    await asyncio.sleep(0.5)
            
            # Extract messages
            message_elements = await self.page.query_selector_all('[data-testid="msg-container"]')
            
            for msg_element in message_elements:
                try:
                    # Get message text
                    text_element = await msg_element.query_selector('.selectable-text')
                    if not text_element:
                        continue
                    
                    text = await text_element.text_content()
                    
                    # Get timestamp
                    time_element = await msg_element.query_selector('[data-testid="msg-meta"]')
                    if not time_element:
                        continue
                    
                    time_str = await time_element.text_content()
                    
                    # Check if it's an outgoing or incoming message
                    is_outgoing = await msg_element.evaluate('el => el.getAttribute("data-testid").includes("out")')
                    
                    # Try to parse the timestamp
                    msg_time = self._parse_timestamp(time_str)
                    
                    # Only include messages after the cutoff time
                    if msg_time and msg_time >= cutoff_time:
                        messages.append({
                            "text": text,
                            "timestamp": msg_time,
                            "time_str": time_str,
                            "is_outgoing": is_outgoing
                        })
                except Exception as e:
                    print(f"Error extracting message: {e}")
                    continue
            
        except Exception as e:
            print(f"Error getting messages: {e}")
        
        return messages
    
    def _parse_timestamp(self, time_str):
        """Parse a timestamp string from WhatsApp.
        
        Args:
            time_str (str): The timestamp string to parse.
            
        Returns:
            datetime.datetime: The parsed timestamp, or None if parsing failed.
        """
        try:
            now = datetime.datetime.now()
            
            # Handle "today" timestamps (e.g., "2:30 PM")
            if ":" in time_str and ("AM" in time_str or "PM" in time_str):
                # Extract hours and minutes
                time_parts = time_str.replace("AM", "").replace("PM", "").strip().split(":")
                hour = int(time_parts[0])
                minute = int(time_parts[1])
                
                # Adjust for PM
                if "PM" in time_str and hour < 12:
                    hour += 12
                elif "AM" in time_str and hour == 12:
                    hour = 0
                
                # Create a datetime object for today with the specified time
                return now.replace(hour=hour, minute=minute, second=0, microsecond=0)
            
            # Handle "yesterday" timestamps
            if "yesterday" in time_str.lower():
                yesterday = now - datetime.timedelta(days=1)
                if ":" in time_str:  # If time is included
                    time_parts = time_str.split()[1].replace("AM", "").replace("PM", "").strip().split(":")
                    hour = int(time_parts[0])
                    minute = int(time_parts[1])
                    if "PM" in time_str and hour < 12:
                        hour += 12
                    elif "AM" in time_str and hour == 12:
                        hour = 0
                    return yesterday.replace(hour=hour, minute=minute, second=0, microsecond=0)
                return yesterday.replace(hour=12, minute=0, second=0, microsecond=0)
            
            return now
        except Exception as e:
            print(f"Error parsing timestamp '{time_str}': {e}")
            return None

async def main():
    """Example usage of the WhatsAppScraper class."""
    async with WhatsAppScraper(headless=False) as scraper:
        # Wait for user to scan QR code and log in
        print("Waiting for login...")
        await asyncio.sleep(5)  # Give some time after login
        
        # Process first 5 chats
        processed_chats = await scraper.get_first_five_chats()
        print(f"\nSuccessfully processed {len(processed_chats)} chats:")
        for i, chat in enumerate(processed_chats, 1):
            print(f"{i}. {chat}")

if __name__ == "__main__":
    asyncio.run(main())