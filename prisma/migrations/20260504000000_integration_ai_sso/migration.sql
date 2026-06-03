-- Add AI_PROVIDER and SSO to IntegrationType enum
ALTER TYPE "IntegrationType" ADD VALUE IF NOT EXISTS 'AI_PROVIDER';
ALTER TYPE "IntegrationType" ADD VALUE IF NOT EXISTS 'SSO';
