backend
 - tmux new -s fastapi
 - tmux attach -t fastapi
 - xvfb-run --auto-servernum --server-args="-screen 0 1024x768x24"     bash -c "uvicorn main:app --host 0.0.0.0 --port 8000"
 
frontend
 - pm2 start "npx next start -H 0.0.0.0 -p 3000" --name nextjs-app
 - pm2 logs
 - pm2 delete nextjs-app
 - pm2 stop nextjs-app



TODO List

Additional session handling options
    Delete existing session - Done
    Reconnect to the existing session - Done
    Avoid disappearing read mark (warning)
Small UI changes for
    Contact page
Production deployment
Small further enhancements

________
UI fix : chat order
Messages : audio, image, video
Contact Name: Specific 
