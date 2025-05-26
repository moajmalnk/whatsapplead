import json
import logging
import os
import shutil
import tempfile
import pickle
from json import dumps, loads
from selenium import webdriver
from selenium.common.exceptions import NoSuchElementException, TimeoutException
from selenium.webdriver.common.desired_capabilities import DesiredCapabilities
from selenium.webdriver.common.by import By
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

class WhatsAPIDriverStatus(object):
    Unknown = 'Unknown'
    NoDriver = 'NoDriver'
    NotConnected = 'NotConnected'
    NotLoggedIn = 'NotLoggedIn'
    LoggedIn = 'LoggedIn'

class WhatsAppConnectionError(Exception):
    """Custom exception for connection errors"""
    pass

class WhatsAPIException(Exception):
    pass

class WhatsAppDriver:
    """
    Enhanced WhatsApp Web driver with comprehensive session management
    """
    
    _PROXY = None

    _URL = "https://web.whatsapp.com"

    _LOCAL_STORAGE_FILE = 'localStorage.json'
    _SESSION_STORAGE_FILE = 'sessionStorage.json'
    _COOKIES_FILE = 'cookies.json'
    _SESSION_DATA_FILE = 'session_data.json'

    _SELECTORS = {
        'qrCode': "canvas[aria-label=\"Scan me!\"]",
        'qrCodePlain': "div[data-ref]",
        'QRReloader': 'div[data-ref] > span > button',
        'mainPage': ".two",
        'chatList': '[data-testid="chat-list"]',
        'messageInput': '[data-testid="compose-text-input"]',
    }

    logger = logging.getLogger(__name__)
    driver = None

    _profile = None

    def get_local_storage(self):
        """Get all localStorage data"""
        return self.driver.execute_script('return window.localStorage;')

    def set_local_storage(self, data):
        """Set localStorage data"""
        self.driver.execute_script(''.join(
            ["window.localStorage.setItem('{}', '{}');".format(k, v.replace("\n", "\\n") if isinstance(v, str) else v)
             for k, v in data.items()]))

    def get_session_storage(self):
        """Get all sessionStorage data"""
        return self.driver.execute_script('return window.sessionStorage;')

    def set_session_storage(self, data):
        """Set sessionStorage data"""
        if data:
            self.driver.execute_script(''.join(
                ["window.sessionStorage.setItem('{}', '{}');".format(k, v.replace("\n", "\\n") if isinstance(v, str) else v)
                 for k, v in data.items()]))

    def get_cookies(self):
        """Get all cookies"""
        return self.driver.get_cookies()

    def set_cookies(self, cookies):
        """Set cookies"""
        if cookies:
            for cookie in cookies:
                try:
                    self.driver.add_cookie(cookie)
                except Exception as e:
                    self.logger.warning(f"Failed to set cookie {cookie.get('name', 'unknown')}: {e}")

    def save_session_data(self, session_file_path=None):
        """
        Save comprehensive session data including localStorage, sessionStorage, and cookies
        
        :param session_file_path: Path to save session data file
        """
        if session_file_path is None:
            if self._profile_path:
                session_file_path = os.path.join(self._profile_path, self._SESSION_DATA_FILE)
            else:
                session_file_path = self._SESSION_DATA_FILE

        try:
            session_data = {
                'localStorage': self.get_local_storage(),
                'sessionStorage': self.get_session_storage(),
                'cookies': self.get_cookies(),
                'url': self.driver.current_url,
                'user_agent': self.driver.execute_script("return navigator.userAgent;")
            }

            with open(session_file_path, 'w', encoding='utf-8') as f:
                json.dump(session_data, f, indent=2, ensure_ascii=False)
                
            self.logger.info(f"Session data saved to {session_file_path}")
            return True

        except Exception as e:
            self.logger.error(f"Failed to save session data: {e}")
            return False

    def load_session_data(self, session_file_path=None):
        """
        Load comprehensive session data and restore session
        
        :param session_file_path: Path to session data file
        :return: True if session was loaded successfully, False otherwise
        """
        if session_file_path is None:
            if self._profile_path:
                session_file_path = os.path.join(self._profile_path, self._SESSION_DATA_FILE)
            else:
                session_file_path = self._SESSION_DATA_FILE

        if not os.path.exists(session_file_path):
            self.logger.info(f"No session file found at {session_file_path}")
            return False

        try:
            with open(session_file_path, 'r', encoding='utf-8') as f:
                session_data = json.load(f)

            # Navigate to WhatsApp Web first
            self.driver.get(self._URL)
            
            # Set cookies first
            if session_data.get('cookies'):
                self.set_cookies(session_data['cookies'])
            
            # Refresh page to apply cookies
            self.driver.refresh()
            
            # Set localStorage
            if session_data.get('localStorage'):
                self.set_local_storage(session_data['localStorage'])
            
            # Set sessionStorage
            if session_data.get('sessionStorage'):
                self.set_session_storage(session_data['sessionStorage'])
            
            # Final refresh to apply all session data
            self.driver.refresh()
            
            self.logger.info("Session data loaded successfully")
            return True

        except Exception as e:
            self.logger.error(f"Failed to load session data: {e}")
            return False

    def save_session_quick(self):
        """
        Quick method to save session - saves to default location
        """
        return self.save_session_data()

    def restore_session(self, session_file_path=None, max_retries=3):
        """
        Restore session with retry mechanism
        
        :param session_file_path: Path to session file
        :param max_retries: Maximum number of restoration attempts
        :return: True if restoration successful, False otherwise
        """
        for attempt in range(max_retries):
            self.logger.info(f"Attempting session restoration (attempt {attempt + 1}/{max_retries})")
            
            if self.load_session_data(session_file_path):
                # Wait a bit for the page to load
                try:
                    WebDriverWait(self.driver, 10).until(
                        EC.any_of(
                            EC.presence_of_element_located((By.CSS_SELECTOR, self._SELECTORS['mainPage'])),
                            EC.presence_of_element_located((By.CSS_SELECTOR, self._SELECTORS['qrCode']))
                        )
                    )
                    
                    if self.is_logged_in():
                        self.logger.info("Session restored successfully - user is logged in")
                        return True
                    else:
                        self.logger.info("Session restored but user needs to scan QR code")
                        return True
                        
                except TimeoutException:
                    self.logger.warning(f"Restoration attempt {attempt + 1} timed out")
            
            if attempt < max_retries - 1:
                self.logger.info("Retrying session restoration...")
                
        self.logger.error("Failed to restore session after all attempts")
        return False

    def connect_with_session(self, session_file_path=None, force_new=False):
        """
        Connect to WhatsApp Web using saved session data
        
        :param session_file_path: Path to session file
        :param force_new: If True, ignores saved session and starts fresh
        :return: True if connected (may still need QR), False if failed
        """
        if not force_new and self.restore_session(session_file_path):
            return True
        
        # Fallback to normal connection
        self.logger.info("Starting fresh connection to WhatsApp Web")
        self.connect()
        return True

    def wait_for_login_and_save(self, timeout=90, auto_save=True, session_file_path=None):
        """
        Wait for login and automatically save session data when logged in
        
        :param timeout: Timeout in seconds
        :param auto_save: Whether to automatically save session after login
        :param session_file_path: Custom path for session file
        :return: True if logged in, False if QR code shown
        """
        result = self.wait_for_login(timeout)
        
        if result and auto_save:
            self.logger.info("Login successful, saving session data...")
            self.save_session_data(session_file_path)
            
        return result

    def is_session_valid(self):
        """
        Check if current session is still valid
        
        :return: True if session is valid and user is logged in
        """
        try:
            return self.is_logged_in() and not self._is_qr_code_present()
        except Exception as e:
            self.logger.error(f"Error checking session validity: {e}")
            return False

    def _is_qr_code_present(self):
        """Check if QR code is present on the page"""
        try:
            self.driver.find_element(By.CSS_SELECTOR, self._SELECTORS['qrCode'])
            return True
        except NoSuchElementException:
            return False

    def refresh_session(self):
        """
        Refresh the current session - useful for maintaining connection
        """
        try:
            current_url = self.driver.current_url
            self.driver.refresh()
            
            # Wait for page to load
            WebDriverWait(self.driver, 10).until(
                EC.any_of(
                    EC.presence_of_element_located((By.CSS_SELECTOR, self._SELECTORS['mainPage'])),
                    EC.presence_of_element_located((By.CSS_SELECTOR, self._SELECTORS['qrCode']))
                )
            )
            
            return self.is_logged_in()
            
        except Exception as e:
            self.logger.error(f"Failed to refresh session: {e}")
            return False

    def save_firefox_profile(self, remove_old=False):
        """Function to save the firefox profile to the permanent one"""
        self.logger.info("Saving profile from %s to %s" % (self._profile.path, self._profile_path))

        if remove_old:
            if os.path.exists(self._profile_path):
                try:
                    shutil.rmtree(self._profile_path)
                except OSError:
                    pass

            shutil.copytree(os.path.join(self._profile.path), self._profile_path,
                            ignore=shutil.ignore_patterns("parent.lock", "lock", ".parentlock"))
        else:
            for item in os.listdir(self._profile.path):
                if item in ["parent.lock", "lock", ".parentlock"]:
                    continue
                s = os.path.join(self._profile.path, item)
                d = os.path.join(self._profile_path, item)
                if os.path.isdir(s):
                    shutil.copytree(s, d,
                                    ignore=shutil.ignore_patterns("parent.lock", "lock", ".parentlock"))
                else:
                    shutil.copy2(s, d)

        # Save both localStorage and comprehensive session data
        with open(os.path.join(self._profile_path, self._LOCAL_STORAGE_FILE), 'w') as f:
            f.write(dumps(self.get_local_storage()))
            
        # Save comprehensive session data
        self.save_session_data(os.path.join(self._profile_path, self._SESSION_DATA_FILE))

    def set_proxy(self, proxy):
        self.logger.info("Setting proxy to %s" % proxy)
        proxy_address, proxy_port = proxy.split(":")
        self._profile.set_preference("network.proxy.type", 1)
        self._profile.set_preference("network.proxy.http", proxy_address)
        self._profile.set_preference("network.proxy.http_port", int(proxy_port))
        self._profile.set_preference("network.proxy.ssl", proxy_address)
        self._profile.set_preference("network.proxy.ssl_port", int(proxy_port))

    def close(self):
        """Closes the selenium instance"""
        self.driver.close()

    def __init__(self, client="firefox", username="API", proxy=None, command_executor=None, loadstyles=False,
                 profile=None, remote=False, headless=False, autoconnect=True, logger=None, extra_params=None, chrome_options=None,
                 executable_path=None, script_timeout=60, element_timeout=30, license_key=None, wapi_version='master'):
        """Initialises the webdriver"""

        self.logger = logger or self.logger
        self.license_key = license_key
        self.remote = remote
        extra_params = extra_params or {}

        if profile is not None:
            self._profile_path = profile
            self.logger.info("Checking for profile at %s" % self._profile_path)
            if not os.path.exists(self._profile_path):
                self.logger.critical("Could not find profile at %s" % profile)
                raise WhatsAPIException("Could not find profile at %s" % profile)
        else:
            self._profile_path = None

        self.client = client.lower()
        if self.client == "firefox":
            if self._profile_path is not None:
                self._profile = webdriver.FirefoxProfile(self._profile_path)
            else:
                self._profile = webdriver.FirefoxProfile()
            if not loadstyles:
                # Disable CSS
                self._profile.set_preference('permissions.default.stylesheet', 2)
                # Disable images
                self._profile.set_preference('permissions.default.image', 2)
                # Disable Flash
                self._profile.set_preference('dom.ipc.plugins.enabled.libflashplayer.so',
                                             'false')
            # Defaults to no proxy
            self._profile.set_preference("network.proxy.type", 0)
            if proxy is not None:
                self.set_proxy(proxy)

            options = Options()

            if headless:
                options.headless = True

            options.profile = self._profile

            capabilities = DesiredCapabilities.FIREFOX.copy()
            capabilities['webStorageEnabled'] = True

            if self.remote:
                self.logger.info("Starting Firefox remote webdriver")

                self.driver = webdriver.Remote(
                    command_executor=command_executor,
                    desired_capabilities=capabilities,
                    options=options,
                    **extra_params
                )
                
            else:
                self.logger.info("Starting Firefox webdriver")

                if executable_path is not None:
                    executable_path = os.path.abspath(executable_path)

                    self.driver = webdriver.Firefox(capabilities=capabilities, options=options,
                                                    executable_path=executable_path,
                                                    **extra_params)
                else:
                    self.driver = webdriver.Firefox(capabilities=capabilities, options=options,
                                                    **extra_params)

        elif self.client == "chrome":
            self._profile = webdriver.ChromeOptions()

            if self._profile_path is not None:
                self._profile.add_argument("--user-data-dir=%s" % self._profile_path)
            if proxy is not None:
                self._profile.add_argument('--proxy-server=%s' % proxy)
            if headless:
                self._profile.add_argument('--headless')
                self._profile.add_argument('--disable-gpu')
                self._profile.add_argument('--remote-debugging-port=9222')
                self._profile.add_argument('--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/80.0.3987.163 Safari/537.36')
            if chrome_options is not None:
                for option in chrome_options:
                    self._profile.add_argument(option)

            capabilities = DesiredCapabilities.CHROME.copy()

            if self.remote:
                self.logger.info("Starting Chrome remote webdriver")
                self.driver = webdriver.Remote(
                    command_executor=command_executor,
                    desired_capabilities=capabilities,
                    options=self._profile,
                    **extra_params
                )

            else:
                self.logger.info("Starting Chrome webdriver")

                if executable_path is not None:
                    self.driver = webdriver.Chrome(executable_path=executable_path, chrome_options=self._profile, **extra_params)
                else:
                    self.driver = webdriver.Chrome(options=self._profile, **extra_params)

        elif client == 'remote':
            self.logger.warning("Client type 'remote' is deprecated and might be removed in future versions. Please, use the method attribute 'remote = True' instead.")

            if self._profile_path is not None:
                self._profile = webdriver.FirefoxProfile(self._profile_path)
            else:
                self._profile = webdriver.FirefoxProfile()

            options = Options()

            if headless:
                options.headless = True
            
            capabilities = DesiredCapabilities.FIREFOX.copy()
            self.driver = webdriver.Remote(
                command_executor=command_executor,
                desired_capabilities=capabilities,
                options=options,
                **extra_params
            )

        else:
            self.logger.error("Invalid client: %s" % client)
        self.username = username

        self.driver.set_script_timeout(script_timeout)
        self.element_timeout = element_timeout

        if autoconnect:
            self.connect()

    def get_status(self):
        """
        Returns status of the driver

        :return: Status
        :rtype: WhatsAPIDriverStatus
        """
        if self.driver is None:
            return WhatsAPIDriverStatus.NotConnected
        if self.driver.session_id is None:
            return WhatsAPIDriverStatus.NotConnected
        try:
            self.driver.find_element_by_css_selector(self._SELECTORS['mainPage'])
            return WhatsAPIDriverStatus.LoggedIn
        except NoSuchElementException:
            pass
        try:
            self.driver.find_element_by_css_selector(self._SELECTORS['qrCode'])
            return WhatsAPIDriverStatus.NotLoggedIn
        except NoSuchElementException:
            pass
        return WhatsAPIDriverStatus.Unknown
    
    def connect(self):
        self.driver.get(self._URL)

        profilePath = ""
        if self.client == "chrome":
            profilePath = ""
        else:
            profilePath = self._profile.path

        local_storage_file = os.path.join(profilePath, self._LOCAL_STORAGE_FILE)
        if os.path.exists(local_storage_file):
            with open(local_storage_file) as f:
                self.set_local_storage(loads(f.read()))

            self.driver.refresh()

    def quit(self):
        self.driver.quit()

    def is_logged_in(self):
        """Returns if user is logged. Can be used if non-block needed for wait_for_login"""

        # instead we use this (temporary) solution:
        # return 'class="app _3dqpi two"' in self.driver.page_source
        return self.driver.execute_script(
            "if (document.querySelector('*[data-icon=chat]') !== null) { return true } else { return false }")

    def is_connected(self):
        """Returns if user's phone is connected to the internet."""
        return self.wapi_functions.isConnected()

    def wait_for_login(self, timeout=90):
        """
        Waits for the app to log in or for the QR to appear
        :return: bool: True if has logged in, false if asked for QR
        """
        WebDriverWait(self.driver, timeout).until(EC.visibility_of_element_located((By.CSS_SELECTOR, self._SELECTORS['mainPage'] + ',' + self._SELECTORS['qrCode'])))
        try:
            self.driver.find_element(By.CSS_SELECTOR, self._SELECTORS['mainPage'])
            return True
        except NoSuchElementException:
            self.driver.find_element(By.CSS_SELECTOR, self._SELECTORS['qrCode'])
            return False


# Example usage
if __name__ == "__main__":
    # Initialize logging
    logging.basicConfig(level=logging.INFO)
    
    # Create WhatsApp driver instance
    driver = WhatsAppDriver(client='chrome',headless=False, profile="qr_cookies")
    
    try:
        # Try to connect using saved session
        if driver.connect_with_session():
            print("Connected to WhatsApp Web")
            
            if driver.is_logged_in():
                print("Already logged in!")
                # Save current session
                driver.save_session_quick()
            else:
                print("Please scan the QR code...")
                # Wait for login and save session automatically
                if driver.wait_for_login_and_save():
                    print("Login successful and session saved!")
                else:
                    print("QR code displayed - please scan to login")
        
        # Keep the browser open for testing
        input("Press Enter to quit...")
        
    except Exception as e:
        print(f"Error: {e}")
    finally:
        driver.quit()