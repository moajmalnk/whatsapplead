"""
Optimized WhatsApp Web Connection Driver
Focused on connection management and session persistence
"""

import json
import logging
import os
import shutil
import tempfile
from selenium import webdriver
from selenium.common.exceptions import NoSuchElementException, TimeoutException
from selenium.webdriver.common.by import By
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait


class WhatsAppConnectionStatus:
    """Connection status constants"""
    NOT_CONNECTED = 'not_connected'
    QR_REQUIRED = 'qr_required'
    LOGGED_IN = 'logged_in'
    LOADING = 'loading'


class WhatsAppConnectionError(Exception):
    """Custom exception for connection errors"""
    pass


class WhatsAppDriver:
    """
    Simplified WhatsApp Web driver focused on connection and session management
    """
    
    _URL = "https://web.whatsapp.com"
    _STORAGE_FOLDER = 'storage'
    _LOCAL_STORAGE_FILE = 'localStorage.json'
    _SESSION_STORAGE_FILE = 'sessionStorage.json'
    
    _SELECTORS = {
        'qr_code': "canvas[aria-label='Scan me!']",
        'qr_plain': "div[data-ref]",
        'qr_reload': 'div[data-ref] > span > button',
        'main_page': "div[data-testid='chat-list']",
        'loading': "div[data-testid='startup']",
    }
    
    def __init__(self, profile_path=None, headless=False, user_agent=None, 
                 timeout=30, logger=None):
        """
        Initialize WhatsApp driver with session persistence
        
        Args:
            profile_path (str): Path to store/load browser profile
            headless (bool): Run browser in headless mode
            user_agent (str): Custom user agent
            timeout (int): Default timeout for operations
            logger: Custom logger instance
        """
        self.logger = logger or logging.getLogger(__name__)
        self.timeout = timeout
        self.profile_path = profile_path
        self.driver = None
        self._temp_profile = None
        
        # Create profile directory if specified
        if profile_path and not os.path.exists(profile_path):
            os.makedirs(profile_path, exist_ok=True)
            
        self._setup_driver(headless, user_agent)
    
    def _setup_driver(self, headless=False, user_agent=None):
        """Setup Firefox WebDriver with optimized settings"""
        options = Options()
        
        if headless:
            options.add_argument('--headless')
        
        # Create Firefox profile
        if self.profile_path:
            profile = webdriver.FirefoxProfile(self.profile_path)
        else:
            profile = webdriver.FirefoxProfile()
            self._temp_profile = profile.path
        
        # Optimize profile settings for performance and session persistence
        profile.set_preference('dom.webdriver.enabled', False)
        profile.set_preference('useAutomationExtension', False)
        profile.set_preference('dom.disable_beforeunload', True)
        profile.set_preference('media.volume_scale', '0.0')
        profile.set_preference('dom.push.enabled', False)
        profile.set_preference('dom.webnotifications.enabled', False)
        
        # Disable images and CSS for better performance (optional)
        profile.set_preference('permissions.default.image', 2)
        profile.set_preference('permissions.default.stylesheet', 2)
        
        # Set custom user agent if provided
        if user_agent:
            profile.set_preference('general.useragent.override', user_agent)
        
        # Enable persistent storage
        profile.set_preference('dom.storage.enabled', True)
        profile.set_preference('browser.cache.disk.enable', True)
        profile.set_preference('browser.cache.memory.enable', True)
        
        options.profile = profile
        
        try:
            self.driver = webdriver.Firefox(options=options)
            self.driver.set_script_timeout(self.timeout)
            self.driver.implicitly_wait(10)
            self.logger.info("Firefox WebDriver initialized successfully")
        except Exception as e:
            self.logger.error(f"Failed to initialize WebDriver: {e}")
            raise WhatsAppConnectionError(f"WebDriver initialization failed: {e}")
    
    def connect(self):
        """
        Connect to WhatsApp Web and restore session if available
        
        Returns:
            str: Connection status
        """
        try:
            self.logger.info("Connecting to WhatsApp Web...")
            self.driver.get(self._URL)
            
            # Restore saved session data
            self._restore_session()
            
            # Refresh page to apply restored session
            self.driver.refresh()
            
            # Wait for page to load and determine status
            return self._wait_for_connection_status()
            
        except Exception as e:
            self.logger.error(f"Connection failed: {e}")
            raise WhatsAppConnectionError(f"Failed to connect: {e}")
    
    def _restore_session(self):
        """Restore localStorage and sessionStorage from saved files"""
        if not self.profile_path:
            return
        
        storage_folder = os.path.join(self.profile_path, self._STORAGE_FOLDER)
        if not os.path.exists(storage_folder):
            return
            
        # Restore localStorage
        local_storage_file = os.path.join(storage_folder, self._LOCAL_STORAGE_FILE)
        if os.path.exists(local_storage_file):
            try:
                with open(local_storage_file, 'r') as f:
                    local_storage = json.load(f)
                    self._set_local_storage(local_storage)
                    self.logger.info("localStorage restored successfully")
            except Exception as e:
                self.logger.warning(f"Failed to restore localStorage: {e}")
        
        # Restore sessionStorage
        session_storage_file = os.path.join(storage_folder, self._SESSION_STORAGE_FILE)
        if os.path.exists(session_storage_file):
            try:
                with open(session_storage_file, 'r') as f:
                    session_storage = json.load(f)
                    self._set_session_storage(session_storage)
                    self.logger.info("sessionStorage restored successfully")
            except Exception as e:
                self.logger.warning(f"Failed to restore sessionStorage: {e}")
    
    def _wait_for_connection_status(self, timeout=None):
        """
        Wait for WhatsApp to load and determine connection status
        
        Returns:
            str: Current connection status
        """
        timeout = timeout or self.timeout
        
        try:
            # Wait for either main page, QR code, or loading screen
            WebDriverWait(self.driver, timeout).until(
                EC.any_of(
                    EC.presence_of_element_located((By.CSS_SELECTOR, self._SELECTORS['main_page'])),
                    EC.presence_of_element_located((By.CSS_SELECTOR, self._SELECTORS['qr_code'])),
                    EC.presence_of_element_located((By.CSS_SELECTOR, self._SELECTORS['loading']))
                )
            )
            
            return self.get_status()
            
        except TimeoutException:
            self.logger.warning("Timeout waiting for WhatsApp to load")
            return WhatsAppConnectionStatus.NOT_CONNECTED
    
    def get_status(self):
        """
        Get current connection status
        
        Returns:
            str: Current status
        """
        try:
            # Check if logged in (main chat interface visible)
            if self.driver.find_elements(By.CSS_SELECTOR, self._SELECTORS['main_page']):
                return WhatsAppConnectionStatus.LOGGED_IN
            
            # Check if QR code is visible
            if self.driver.find_elements(By.CSS_SELECTOR, self._SELECTORS['qr_code']):
                return WhatsAppConnectionStatus.QR_REQUIRED
            
            # Check if still loading
            if self.driver.find_elements(By.CSS_SELECTOR, self._SELECTORS['loading']):
                return WhatsAppConnectionStatus.LOADING
            
            return WhatsAppConnectionStatus.NOT_CONNECTED
            
        except Exception as e:
            self.logger.error(f"Error checking status: {e}")
            return WhatsAppConnectionStatus.NOT_CONNECTED
    
    def is_logged_in(self):
        """Check if user is logged in"""
        return self.get_status() == WhatsAppConnectionStatus.LOGGED_IN
    
    def wait_for_login(self, timeout=None):
        """
        Wait for user to complete QR scan and login
        
        Args:
            timeout (int): Maximum time to wait
            
        Returns:
            bool: True if logged in successfully
        """
        timeout = timeout or 90
        start_time = 0
        
        while start_time < timeout:
            status = self.get_status()
            
            if status == WhatsAppConnectionStatus.LOGGED_IN:
                self.logger.info("Login successful!")
                self.save_session()
                return True
            elif status == WhatsAppConnectionStatus.QR_REQUIRED:
                self.logger.info("QR code visible, waiting for scan...")
            
            self.driver.implicitly_wait(2)
            start_time += 2
        
        self.logger.warning("Login timeout reached")
        return False
    
    def get_qr_code(self, filename=None):
        """
        Get QR code image for manual scanning
        
        Args:
            filename (str): Optional filename to save QR code
            
        Returns:
            str: Path to QR code image file
        """
        try:
            self._reload_qr()
            qr_element = WebDriverWait(self.driver, 10).until(
                EC.presence_of_element_located((By.CSS_SELECTOR, self._SELECTORS['qr_code']))
            )
            
            if filename is None:
                fd, filename = tempfile.mkstemp(suffix='.png', prefix='whatsapp_qr_')
                os.close(fd)
            
            qr_element.screenshot(filename)
            self.logger.info(f"QR code saved to: {filename}")
            return filename
            
        except Exception as e:
            self.logger.error(f"Failed to get QR code: {e}")
            raise WhatsAppConnectionError(f"QR code capture failed: {e}")
    
    def get_qr_base64(self):
        """Get QR code as base64 string"""
        try:
            self._reload_qr()
            qr_element = WebDriverWait(self.driver, 10).until(
                EC.presence_of_element_located((By.CSS_SELECTOR, self._SELECTORS['qr_code']))
            )
            return qr_element.screenshot_as_base64
        except Exception as e:
            self.logger.error(f"Failed to get QR code as base64: {e}")
            raise WhatsAppConnectionError(f"QR code capture failed: {e}")
    
    def _reload_qr(self):
        """Reload QR code if reload button is available"""
        try:
            reload_btn = self.driver.find_element(By.CSS_SELECTOR, self._SELECTORS['qr_reload'])
            reload_btn.click()
            self.logger.debug("QR code reloaded")
        except NoSuchElementException:
            pass
    
    def save_session(self):
        """Save current session data for future use"""
        if not self.profile_path:
            self.logger.warning("No profile path specified, cannot save session")
            return False
        
        try:
            # Create storage folder if it doesn't exist
            storage_folder = os.path.join(self.profile_path, self._STORAGE_FOLDER)
            os.makedirs(storage_folder, exist_ok=True)
            
            # Save localStorage
            local_storage = self._get_local_storage()
            local_storage_file = os.path.join(storage_folder, self._LOCAL_STORAGE_FILE)
            with open(local_storage_file, 'w') as f:
                json.dump(local_storage, f)
            
            # Save sessionStorage
            session_storage = self._get_session_storage()
            session_storage_file = os.path.join(storage_folder, self._SESSION_STORAGE_FILE)
            with open(session_storage_file, 'w') as f:
                json.dump(session_storage, f)
            
            # Save Firefox profile if using temporary profile
            if self._temp_profile and self.profile_path:
                self._save_firefox_profile()
            
            self.logger.info("Session saved successfully")
            return True
            
        except Exception as e:
            self.logger.error(f"Failed to save session: {e}")
            return False
    
    def _get_local_storage(self):
        """Get current localStorage data"""
        return self.driver.execute_script('return window.localStorage;')
    
    def _get_session_storage(self):
        """Get current sessionStorage data"""
        return self.driver.execute_script('return window.sessionStorage;')
    
    def _set_local_storage(self, data):
        """Set localStorage data"""
        script = ''.join([
            f"window.localStorage.setItem('{k}', '{str(v).replace(chr(10), chr(92) + chr(110))}');"
            for k, v in data.items()
        ])
        self.driver.execute_script(script)
    
    def _set_session_storage(self, data):
        """Set sessionStorage data"""
        script = ''.join([
            f"window.sessionStorage.setItem('{k}', '{str(v).replace(chr(10), chr(92) + chr(110))}');"
            for k, v in data.items()
        ])
        self.driver.execute_script(script)
    
    def _save_firefox_profile(self):
        """Save Firefox profile data"""
        if not self._temp_profile or not self.profile_path:
            return
        
        try:
            for item in os.listdir(self._temp_profile):
                if item in ["parent.lock", "lock", ".parentlock"]:
                    continue
                    
                src = os.path.join(self._temp_profile, item)
                dst = os.path.join(self.profile_path, item)
                
                if os.path.isdir(src):
                    if os.path.exists(dst):
                        shutil.rmtree(dst)
                    shutil.copytree(src, dst, ignore=shutil.ignore_patterns(
                        "parent.lock", "lock", ".parentlock"
                    ))
                else:
                    shutil.copy2(src, dst)
                    
            self.logger.debug("Firefox profile saved")
            
        except Exception as e:
            self.logger.warning(f"Failed to save Firefox profile: {e}")
    
    def screenshot(self, filename):
        """Take screenshot of current page"""
        return self.driver.get_screenshot_as_file(filename)
    
    def close(self):
        """Close the browser"""
        if self.driver:
            try:
                self.driver.close()
                self.logger.info("Browser closed")
            except Exception as e:
                self.logger.warning(f"Error closing browser: {e}")
    
    def quit(self):
        """Quit the WebDriver and clean up"""
        if self.driver:
            try:
                # Save session before quitting
                if self.is_logged_in():
                    self.save_session()
                
                self.driver.quit()
                self.logger.info("WebDriver quit successfully")
            except Exception as e:
                self.logger.warning(f"Error quitting WebDriver: {e}")
            finally:
                self.driver = None
    
    def __enter__(self):
        """Context manager entry"""
        return self
    
    def __exit__(self, exc_type, exc_val, exc_tb):
        """Context manager exit"""
        self.quit()


# Example usage
if __name__ == "__main__":
    # Setup logging
    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
    )
    
    # Initialize driver with session persistence
    with WhatsAppDriver(profile_path="./whatsapp_session") as driver:
        # Connect to WhatsApp Web
        status = driver.connect()
        print(f"Connection status: {status}")
        
        if status == WhatsAppConnectionStatus.QR_REQUIRED:
            # Save QR code for scanning
            qr_path = driver.get_qr_code("qr_code.png")
            print(f"QR code saved to: {qr_path}")
            print("Please scan the QR code with your phone...")
            
            # Wait for login
            if driver.wait_for_login(timeout=120):
                print("Successfully logged in!")
            else:
                print("Login failed or timed out")
        
        elif status == WhatsAppConnectionStatus.LOGGED_IN:
            print("Already logged in! Session restored successfully.")
        
        # Keep the session alive
        input("Press Enter to exit...")