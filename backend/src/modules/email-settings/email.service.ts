import nodemailer from 'nodemailer';
import { google } from 'googleapis';
import { query } from '../../database/db';

interface EmailSettings {
  provider: 'gmail_oauth2' | 'smtp';
  gmail_address?: string;
  gmail_app_password?: string;
  oauth_client_id?: string;
  oauth_client_secret?: string;
  oauth_refresh_token?: string;
  smtp_host?: string;
  smtp_port?: number;
  smtp_username?: string;
  smtp_password?: string;
  smtp_encryption?: string;
  from_name?: string;
  from_email?: string;
  is_enabled?: boolean;
}

async function createTransporter(settings: EmailSettings) {
  if (settings.provider === 'gmail_oauth2' && settings.oauth_client_id) {
    const oauth2Client = new google.auth.OAuth2(
      settings.oauth_client_id,
      settings.oauth_client_secret,
      'https://developers.google.com/oauthplayground'
    );
    oauth2Client.setCredentials({ refresh_token: settings.oauth_refresh_token });
    const { token } = await oauth2Client.getAccessToken();

    return nodemailer.createTransport({
      service: 'gmail',
      auth: {
        type: 'OAuth2',
        user: settings.gmail_address,
        clientId: settings.oauth_client_id,
        clientSecret: settings.oauth_client_secret,
        refreshToken: settings.oauth_refresh_token,
        accessToken: token || '',
      },
    });
  }

  // SMTP
  const secure = settings.smtp_encryption === 'SSL';
  return nodemailer.createTransport({
    host: settings.smtp_host,
    port: settings.smtp_port || 587,
    secure,
    auth: {
      user: settings.smtp_username,
      pass: settings.smtp_password,
    },
  });
}

async function getEmailSettings(): Promise<EmailSettings | null> {
  const { rows } = await query('SELECT * FROM email_settings WHERE is_enabled = true LIMIT 1');
  return rows[0] || null;
}

export async function sendEmail(options: {
  to: string;
  subject: string;
  html: string;
  text?: string;
}): Promise<{ success: boolean; error?: string }> {
  const settings = await getEmailSettings();
  if (!settings) {
    console.warn('Email sending skipped: no email settings configured or enabled');
    return { success: false, error: 'Email not configured' };
  }

  try {
    const transporter = await createTransporter(settings);
    const fromName = settings.from_name || 'Pulse';
    const fromEmail = settings.from_email || settings.gmail_address || settings.smtp_username;

    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text,
    });
    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    console.error('Email send error:', msg);
    return { success: false, error: msg };
  }
}

export async function sendTestEmail(
  settings: EmailSettings,
  to: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const transporter = await createTransporter(settings);
    const fromName = settings.from_name || 'Pulse';
    const fromEmail = settings.from_email || settings.gmail_address || settings.smtp_username;

    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to,
      subject: 'Pulse Email Settings Test',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto;">
          <h2 style="color: #6366f1;">Pulse Email Test</h2>
          <p>This is a test email from your Pulse platform.</p>
          <p>Your email settings are configured correctly.</p>
          <p style="color: #6b7280; font-size: 12px;">Sent from Pulse Super Admin</p>
        </div>
      `,
    });
    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return { success: false, error: msg };
  }
}

export async function sendOnboardingEmail(params: {
  to: string;
  displayName: string;
  organisationName: string;
  tempPassword: string;
  onboardingToken: string;
  slug: string;
}): Promise<void> {
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:9901';
  const resetUrl = `${frontendUrl}/onboarding?token=${params.onboardingToken}&slug=${params.slug}`;

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f8fafc; margin: 0; padding: 20px; }
        .container { max-width: 520px; margin: 0 auto; background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,0.08); }
        .header { background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%); padding: 36px 32px; }
        .header h1 { color: white; margin: 0; font-size: 24px; font-weight: 700; }
        .header p { color: rgba(255,255,255,0.8); margin: 4px 0 0; font-size: 14px; }
        .body { padding: 32px; }
        .body p { color: #374151; line-height: 1.6; margin: 0 0 16px; }
        .credentials { background: #f1f5f9; border-radius: 8px; padding: 20px; margin: 20px 0; }
        .credentials p { margin: 4px 0; font-size: 14px; color: #1e293b; }
        .credentials strong { color: #6366f1; }
        .btn { display: inline-block; background: linear-gradient(135deg, #6366f1, #8b5cf6); color: white; text-decoration: none; padding: 14px 28px; border-radius: 8px; font-weight: 600; font-size: 15px; margin: 8px 0; }
        .footer { padding: 20px 32px; border-top: 1px solid #e5e7eb; }
        .footer p { color: #9ca3af; font-size: 12px; margin: 0; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Welcome to Pulse</h1>
          <p>Communication that respects your attention</p>
        </div>
        <div class="body">
          <p>Hi <strong>${params.displayName}</strong>,</p>
          <p>Your Pulse workspace for <strong>${params.organisationName}</strong> has been created. You've been set up as the workspace administrator.</p>
          <div class="credentials">
            <p><strong>Workspace:</strong> ${params.organisationName}</p>
            <p><strong>Email:</strong> ${params.to}</p>
            <p><strong>Temporary Password:</strong> ${params.tempPassword}</p>
          </div>
          <p>Please click the button below to set your password and access your workspace:</p>
          <a href="${resetUrl}" class="btn">Set Password & Get Started</a>
          <p style="margin-top: 20px; font-size: 13px; color: #6b7280;">This link expires in 7 days. After setting your password, you can invite your team members.</p>
        </div>
        <div class="footer">
          <p>Pulse — Communication that respects your attention. If you didn't expect this email, please ignore it.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  await sendEmail({
    to: params.to,
    subject: `Welcome to Pulse — ${params.organisationName} workspace is ready`,
    html,
    text: `Welcome to Pulse! Your workspace: ${params.organisationName}. Email: ${params.to}. Temp Password: ${params.tempPassword}. Set your password at: ${resetUrl}`,
  });
}

export async function sendPasswordResetEmail(params: {
  to: string;
  displayName: string;
  resetToken: string;
  slug: string;
}): Promise<void> {
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:9901';
  const resetUrl = `${frontendUrl}/reset-password?token=${params.resetToken}&slug=${params.slug}`;

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f8fafc; margin: 0; padding: 20px; }
        .container { max-width: 520px; margin: 0 auto; background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,0.08); }
        .header { background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%); padding: 36px 32px; }
        .header h1 { color: white; margin: 0; font-size: 24px; font-weight: 700; }
        .body { padding: 32px; }
        .body p { color: #374151; line-height: 1.6; margin: 0 0 16px; }
        .btn { display: inline-block; background: linear-gradient(135deg, #6366f1, #8b5cf6); color: white; text-decoration: none; padding: 14px 28px; border-radius: 8px; font-weight: 600; font-size: 15px; }
        .footer { padding: 20px 32px; border-top: 1px solid #e5e7eb; }
        .footer p { color: #9ca3af; font-size: 12px; margin: 0; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header"><h1>Reset Your Password</h1></div>
        <div class="body">
          <p>Hi <strong>${params.displayName}</strong>,</p>
          <p>We received a request to reset your Pulse password. Click the button below:</p>
          <a href="${resetUrl}" class="btn">Reset Password</a>
          <p style="margin-top: 20px; font-size: 13px; color: #6b7280;">This link expires in 1 hour. If you didn't request this, you can safely ignore this email.</p>
        </div>
        <div class="footer"><p>Pulse — Communication that respects your attention.</p></div>
      </div>
    </body>
    </html>
  `;

  await sendEmail({
    to: params.to,
    subject: 'Reset your Pulse password',
    html,
  });
}
