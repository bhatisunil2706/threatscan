-- Phase 3: GitHub and GitLab integrations
ALTER TYPE "IntegrationType" ADD VALUE IF NOT EXISTS 'GITHUB';
ALTER TYPE "IntegrationType" ADD VALUE IF NOT EXISTS 'GITLAB';
