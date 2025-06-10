import base64

from playwright.sync_api import sync_playwright
from engine.config import SESSION_DIR

from database import SessionLocal
from crud import update_whatsapp_session

def launch_whatsapp_qr(session_name: str, session_id: int):
    with sync_playwright() as p:
        browser = p.firefox.launch_persistent_context(
            user_data_dir=f"{SESSION_DIR}/{session_name}",
            headless=True  
        )
        page = browser.pages[0] if browser.pages else browser.new_page()
        page.goto("https://web.whatsapp.com")

        page.wait_for_load_state("networkidle")
        page.wait_for_timeout(5000)

        try:
            page.wait_for_selector("canvas", timeout=90000)
            qr_element = page.query_selector("canvas")
            qr_bytes = qr_element.screenshot()
            with open(f"{SESSION_DIR}/{session_name}/qr_code.png", "wb") as f:
                f.write(qr_bytes)
            print(">> QR image captured.")
        except Exception as e:
            print(f"QR code not found: {e}")
            browser.close()
            return False

        try:
            page.wait_for_selector("#pane-side", timeout=60000)
            db = SessionLocal()
            update_whatsapp_session(db,session_id=session_id)
            print(">> Logged in!")
        except Exception as e:
            print(f"Login timeout: {e}")
            browser.close()
            return False
        finally:
            db.close()
        browser.close()
        return True
    
def get_qr_image_base64(qr_file_path):
    with open(qr_file_path, "rb") as f:
        img = f.read()
    encoded_string = base64.b64encode(img).decode("utf-8")
    return f"data:image/png;base64,{encoded_string}"