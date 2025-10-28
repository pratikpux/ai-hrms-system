# ai_service.py - FastAPI AI Microservice
from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Dict, Optional
import openai
import PyPDF2
import docx
import json
import re
from datetime import datetime
import io

app = FastAPI(title="HRMS AI Service")

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# OpenAI Configuration (using GPT-4)
openai.api_key = "YOUR_OPENAI_API_KEY"  # Set via environment variable

# ==================== MODELS ====================

class ResumeAnalysisRequest(BaseModel):
    resume_text: str
    job_description: str
    job_requirements: List[str]

class ResumeAnalysisResponse(BaseModel):
    score: float
    strengths: List[str]
    weaknesses: List[str]
    skills_match: Dict[str, bool]
    experience_years: Optional[int]
    education_level: str
    recommendation: str
    detailed_analysis: str

class InterviewRequest(BaseModel):
    candidate_name: str
    job_title: str
    conversation_history: List[Dict[str, str]]
    candidate_response: str

class InterviewResponse(BaseModel):
    ai_question: str
    analysis: Dict
    is_complete: bool
    final_score: Optional[float]

# ==================== RESUME PARSING ====================

def extract_text_from_pdf(file_content: bytes) -> str:
    """Extract text from PDF resume"""
    try:
        pdf_reader = PyPDF2.PdfReader(io.BytesIO(file_content))
        text = ""
        for page in pdf_reader.pages:
            text += page.extract_text()
        return text
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"PDF parsing error: {str(e)}")

def extract_text_from_docx(file_content: bytes) -> str:
    """Extract text from DOCX resume"""
    try:
        doc = docx.Document(io.BytesIO(file_content))
        text = "\n".join([paragraph.text for paragraph in doc.paragraphs])
        return text
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"DOCX parsing error: {str(e)}")

@app.post("/api/ai/parse-resume")
async def parse_resume(file: UploadFile = File(...)):
    """Parse resume and extract text"""
    try:
        content = await file.read()
        filename = file.filename.lower()
        
        if filename.endswith('.pdf'):
            text = extract_text_from_pdf(content)
        elif filename.endswith('.docx'):
            text = extract_text_from_docx(content)
        elif filename.endswith('.txt'):
            text = content.decode('utf-8')
        else:
            raise HTTPException(status_code=400, detail="Unsupported file format")
        
        return {"resume_text": text, "success": True}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ==================== AI RESUME SCREENING ====================

@app.post("/api/ai/analyze-resume", response_model=ResumeAnalysisResponse)
async def analyze_resume(request: ResumeAnalysisRequest):
    """
    AI-powered resume analysis using GPT-4
    Evaluates candidate fit based on job requirements
    """
    try:
        # Construct analysis prompt
        prompt = f"""
You are an expert HR recruiter analyzing a candidate's resume for a job position.

JOB DESCRIPTION:
{request.job_description}

REQUIRED SKILLS/QUALIFICATIONS:
{', '.join(request.job_requirements)}

CANDIDATE'S RESUME:
{request.resume_text}

Analyze this resume thoroughly and provide a structured evaluation in JSON format:

{{
  "score": <overall match score from 0-100>,
  "strengths": [<list of candidate's key strengths relevant to the job>],
  "weaknesses": [<list of gaps or areas of concern>],
  "skills_match": {{<each required skill: true/false if candidate has it>}},
  "experience_years": <total years of relevant experience>,
  "education_level": "<highest education level>",
  "recommendation": "<strong_hire|hire|maybe|no_hire>",
  "detailed_analysis": "<comprehensive analysis paragraph>"
}}

Be objective, thorough, and fair in your evaluation.
"""

        # Call OpenAI GPT-4
        response = openai.ChatCompletion.create(
            model="gpt-4",
            messages=[
                {"role": "system", "content": "You are an expert HR recruiter and resume analyst."},
                {"role": "user", "content": prompt}
            ],
            temperature=0.3,
            max_tokens=1500
        )

        # Parse AI response
        ai_response = response.choices[0].message.content
        
        # Extract JSON from response (handle markdown code blocks)
        json_match = re.search(r'```json\s*(.*?)\s*```', ai_response, re.DOTALL)
        if json_match:
            ai_response = json_match.group(1)
        
        analysis = json.loads(ai_response)

        return ResumeAnalysisResponse(**analysis)

    except json.JSONDecodeError as e:
        raise HTTPException(status_code=500, detail=f"Failed to parse AI response: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Resume analysis failed: {str(e)}")

# ==================== AI CONVERSATIONAL INTERVIEW ====================

@app.post("/api/ai/interview", response_model=InterviewResponse)
async def conduct_interview(request: InterviewRequest):
    """
    AI-powered conversational interview
    Conducts dynamic interview based on candidate responses
    """
    try:
        # Determine interview stage based on conversation length
        num_questions = len([msg for msg in request.conversation_history if msg['role'] == 'assistant'])
        is_complete = num_questions >= 5  # 5 questions total

        if is_complete:
            # Final evaluation
            conversation_text = "\n".join([
                f"{msg['role']}: {msg['content']}" 
                for msg in request.conversation_history
            ])

            evaluation_prompt = f"""
You are evaluating a candidate interview for the position of {request.job_title}.

INTERVIEW TRANSCRIPT:
{conversation_text}

CANDIDATE'S FINAL RESPONSE:
{request.candidate_response}

Provide a comprehensive evaluation in JSON format:
{{
  "final_score": <score from 0-100>,
  "communication_score": <0-100>,
  "technical_knowledge": <0-100>,
  "problem_solving": <0-100>,
  "cultural_fit": <0-100>,
  "strengths": [<key strengths observed>],
  "concerns": [<any concerns or red flags>],
  "recommendation": "<strong_hire|hire|maybe|no_hire>",
  "summary": "<detailed evaluation summary>"
}}
"""

            response = openai.ChatCompletion.create(
                model="gpt-4",
                messages=[
                    {"role": "system", "content": "You are an expert interviewer evaluating candidates."},
                    {"role": "user", "content": evaluation_prompt}
                ],
                temperature=0.3
            )

            evaluation = json.loads(response.choices[0].message.content)

            return InterviewResponse(
                ai_question="",
                analysis=evaluation,
                is_complete=True,
                final_score=evaluation['final_score']
            )

        else:
            # Generate next question based on conversation
            conversation_messages = [
                {"role": "system", "content": f"""You are an AI interviewer conducting a professional interview 
                for the position of {request.job_title}. Ask thoughtful, relevant questions to assess the 
                candidate's qualifications, experience, and fit. Ask one question at a time. Be professional 
                and conversational."""}
            ]

            # Add conversation history
            for msg in request.conversation_history:
                conversation_messages.append({
                    "role": msg['role'],
                    "content": msg['content']
                })

            # Add latest candidate response
            if request.candidate_response:
                conversation_messages.append({
                    "role": "user",
                    "content": request.candidate_response
                })

            # Generate next question
            response = openai.ChatCompletion.create(
                model="gpt-4",
                messages=conversation_messages,
                temperature=0.7,
                max_tokens=200
            )

            next_question = response.choices[0].message.content

            # Quick analysis of current response
            if request.candidate_response:
                analysis_response = openai.ChatCompletion.create(
                    model="gpt-4",
                    messages=[
                        {"role": "system", "content": "Briefly analyze this interview response (2-3 sentences)."},
                        {"role": "user", "content": f"Question context: {conversation_messages[-2]['content']}\n\nCandidate response: {request.candidate_response}"}
                    ],
                    temperature=0.3,
                    max_tokens=100
                )
                response_analysis = analysis_response.choices[0].message.content
            else:
                response_analysis = "Interview starting"

            return InterviewResponse(
                ai_question=next_question,
                analysis={"response_feedback": response_analysis},
                is_complete=False,
                final_score=None
            )

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Interview process failed: {str(e)}")

# ==================== VOICE TRANSCRIPTION ====================

@app.post("/api/ai/transcribe-audio")
async def transcribe_audio(audio: UploadFile = File(...)):
    """
    Transcribe audio interview responses using OpenAI Whisper
    """
    try:
        audio_content = await audio.read()
        
        # Use OpenAI Whisper for transcription
        transcript = openai.Audio.transcribe(
            model="whisper-1",
            file=audio_content
        )

        return {
            "transcript": transcript['text'],
            "success": True
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Transcription failed: {str(e)}")

# ==================== SENTIMENT & PERSONALITY ANALYSIS ====================

@app.post("/api/ai/analyze-personality")
async def analyze_personality(text: str):
    """
    Analyze candidate personality traits from interview responses
    """
    try:
        prompt = f"""
Analyze the following text and provide personality insights suitable for HR evaluation:

TEXT:
{text}

Provide analysis in JSON format:
{{
  "communication_style": "<clear description>",
  "confidence_level": "<low|medium|high>",
  "enthusiasm": "<score 0-100>",
  "leadership_indicators": [<observed traits>],
  "team_player_indicators": [<observed traits>],
  "red_flags": [<any concerns>],
  "overall_impression": "<summary>"
}}
"""

        response = openai.ChatCompletion.create(
            model="gpt-4",
            messages=[
                {"role": "system", "content": "You are a professional psychologist analyzing communication patterns."},
                {"role": "user", "content": prompt}
            ],
            temperature=0.3
        )

        analysis = json.loads(response.choices[0].message.content)
        return analysis

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Personality analysis failed: {str(e)}")

# ==================== BATCH PROCESSING ====================

@app.post("/api/ai/batch-screen-resumes")
async def batch_screen_resumes(
    job_description: str,
    requirements: List[str],
    resumes: List[Dict[str, str]]
):
    """
    Screen multiple resumes in batch for efficiency
    """
    try:
        results = []
        
        for resume_data in resumes:
            analysis = await analyze_resume(
                ResumeAnalysisRequest(
                    resume_text=resume_data['text'],
                    job_description=job_description,
                    job_requirements=requirements
                )
            )
            
            results.append({
                "candidate_id": resume_data.get('id'),
                "candidate_name": resume_data.get('name'),
                "analysis": analysis.dict()
            })

        # Sort by score
        results.sort(key=lambda x: x['analysis']['score'], reverse=True)

        return {
            "total_screened": len(results),
            "results": results,
            "top_candidates": results[:10]  # Top 10
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Batch screening failed: {str(e)}")

# ==================== HEALTH CHECK ====================

@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "HRMS AI Service",
        "timestamp": datetime.now().isoformat()
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)