import { config } from '../config.js';
import { logEvent } from '../observability.js';

interface SentEmailRecord {
  to: string;
  subject: string;
  resetUrl: string;
  token: string;
  timestamp: string;
}

class EmailService {
  private recentEmails: SentEmailRecord[] = [];

  public async sendPasswordResetEmail(to: string, token: string): Promise<void> {
    const resetUrl = `${config.frontendUrl}/reset-password?token=${encodeURIComponent(token)}`;
    const timestamp = new Date().toISOString();

    // In production or unless explicit dev token inspection is enabled, do not store tokens in memory
    if (!config.isProduction && config.enableDevTokens) {
      this.recentEmails.unshift({
        to,
        subject: 'Reset your Codewise password',
        resetUrl,
        token,
        timestamp,
      });
      if (this.recentEmails.length > 50) this.recentEmails.pop();
    }

    // Check if external Resend API key or SMTP is provided
    if (config.resendApiKey) {
      try {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          signal: AbortSignal.timeout(10_000),
          headers: {
            Authorization: `Bearer ${config.resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: config.fromEmail,
            to,
            subject: 'Reset your Codewise password',
            html: `
              <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
                <h2 style="color: #6366f1;">Codewise Password Reset</h2>
                <p>You requested a password reset for your Codewise account. Click the button below to reset your password:</p>
                <div style="margin: 24px 0;">
                  <a href="${resetUrl}" style="background-color: #6366f1; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">
                    Reset Password
                  </a>
                </div>
                <p style="color: #64748b; font-size: 13px;">This link will expire in 1 hour. If you didn't request this, you can safely ignore this email.</p>
              </div>
            `,
          }),
        });
        if (!response.ok) {
          logEvent('error', 'provider_failure', { provider: 'resend', operation: 'password_reset', status: response.status });
        }
      } catch {
        logEvent('error', 'provider_failure', { provider: 'resend', operation: 'password_reset' });
      }
    } else if (config.isProduction) {
      logEvent('error', 'provider_failure', { provider: 'resend', operation: 'password_reset', reason: 'unconfigured' });
    }

    // Only log raw tokens if development tokens are explicitly enabled
    if (!config.isProduction && config.enableDevTokens) {
      console.log('\n================== [EMAIL DISPATCHED] ==================');
      console.log(`To: ${to}`);
      console.log(`Subject: Reset your Codewise password`);
      console.log(`Reset URL: ${resetUrl}`);
      console.log(`Token: ${token}`);
      console.log('========================================================\n');
    }
  }

  public async sendEmailVerificationEmail(to: string, token: string): Promise<void> {
    const verificationUrl = `${config.frontendUrl}/verify-email?token=${encodeURIComponent(token)}`;
    const timestamp = new Date().toISOString();

    if (!config.isProduction && config.enableDevTokens) {
      this.recentEmails.unshift({
        to,
        subject: 'Verify your Codewise email address',
        resetUrl: verificationUrl,
        token,
        timestamp,
      });
      if (this.recentEmails.length > 50) this.recentEmails.pop();
    }

    if (config.resendApiKey) {
      try {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          signal: AbortSignal.timeout(10_000),
          headers: {
            Authorization: `Bearer ${config.resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: config.fromEmail,
            to,
            subject: 'Verify your Codewise email address',
            html: `
              <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
                <h2 style="color: #6366f1;">Welcome to Codewise!</h2>
                <p>Please confirm your email address by clicking the button below:</p>
                <div style="margin: 24px 0;">
                  <a href="${verificationUrl}" style="background-color: #6366f1; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">
                    Verify Email Address
                  </a>
                </div>
                <p style="color: #64748b; font-size: 13px;">This link will expire in 24 hours. If you did not create a Codewise account, you can safely ignore this email.</p>
              </div>
            `,
          }),
        });
        if (!response.ok) {
          logEvent('error', 'provider_failure', { provider: 'resend', operation: 'email_verification', status: response.status });
        }
      } catch {
        logEvent('error', 'provider_failure', { provider: 'resend', operation: 'email_verification' });
      }
    } else if (config.isProduction) {
      logEvent('error', 'provider_failure', { provider: 'resend', operation: 'email_verification', reason: 'unconfigured' });
    }

    if (!config.isProduction && config.enableDevTokens) {
      console.log('\n================== [VERIFICATION EMAIL DISPATCHED] ==================');
      console.log(`To: ${to}`);
      console.log(`Subject: Verify your Codewise email address`);
      console.log(`Verification URL: ${verificationUrl}`);
      console.log(`Token: ${token}`);
      console.log('=====================================================================\n');
    }
  }

  public getRecentEmails(): SentEmailRecord[] {
    if (config.isProduction || !config.enableDevTokens) {
      return [];
    }
    return [...this.recentEmails];
  }
}

export const emailService = new EmailService();
