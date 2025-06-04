from fastapi import APIRouter, HTTPException
from schedules.scheduler import scheduler
import logging

router = APIRouter(prefix="/scheduler", tags=["scheduler"])
logger = logging.getLogger(__name__)

@router.get("/jobs")
async def get_scheduled_jobs():
    """Get all scheduled jobs information"""
    jobs = []
    for job in scheduler.get_jobs():
        jobs.append({
            "id": job.id,
            "name": job.name,
            "next_run": str(job.next_run_time),
            "trigger": str(job.trigger)
        })
    return {"jobs": jobs}

@router.post("/jobs/{job_id}/pause")
async def pause_job(job_id: str):
    """Pause a specific job"""
    try:
        scheduler.pause_job(job_id)
        return {"message": f"Job {job_id} paused successfully"}
    except Exception as e:
        raise HTTPException(status_code=404, detail=f"Job not found: {str(e)}")

@router.post("/jobs/{job_id}/resume")
async def resume_job(job_id: str):
    """Resume a specific job"""
    try:
        scheduler.resume_job(job_id)
        return {"message": f"Job {job_id} resumed successfully"}
    except Exception as e:
        raise HTTPException(status_code=404, detail=f"Job not found: {str(e)}")

@router.delete("/jobs/{job_id}")
async def remove_job(job_id: str):
    """Remove a specific job"""
    try:
        scheduler.remove_job(job_id)
        return {"message": f"Job {job_id} removed successfully"}
    except Exception as e:
        raise HTTPException(status_code=404, detail=f"Job not found: {str(e)}")

@router.post("/jobs/{job_id}/run")
async def run_job_now(job_id: str):
    """Trigger a job to run immediately"""
    try:
        job = scheduler.get_job(job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Job not found")
        
        # Run the job function directly
        await job.func()
        return {"message": f"Job {job_id} executed successfully"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error running job: {str(e)}")