FROM python:3.11-slim

# 1. Install OS-level dependencies and xvfb
RUN apt-get update && apt-get install -y \
    curl \
    wget \
    gnupg \
    xvfb \
    xauth \
    libglib2.0-0 \
    libnss3 \
    libgdk-pixbuf2.0-0 \
    libgtk-3-0 \
    libxss1 \
    libasound2 \
    libx11-xcb1 \
    libxcomposite1 \
    libxdamage1 \
    libxrandr2 \
    libdbus-1-3 \
    libxtst6 \
    libxshmfence1 \
    --no-install-recommends && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/*

# 2. Set working directory
WORKDIR /app

# 3. Install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 4. Install Playwright and its dependencies
RUN pip install playwright && playwright install

# 5. Copy app code
COPY . .

# 6. Set up virtual display for Playwright
# Set DISPLAY environment variable and initialize xauth
RUN export DISPLAY=:99 && \
    Xvfb :99 -screen 0 1024x768x24 & \
    xauth add $DISPLAY . $(mcookie)

# 7. Run FastAPI with xvfb-run for GUI support
CMD ["xvfb-run", "--auto-servernum", "--server-args=-screen 0 1024x768x24", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
