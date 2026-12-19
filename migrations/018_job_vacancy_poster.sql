-- Migration: 018_job_vacancy_poster.sql
-- Add poster_url column to job_vacancies for direct job vacancy poster images

ALTER TABLE job_vacancies ADD COLUMN IF NOT EXISTS poster_url TEXT;
