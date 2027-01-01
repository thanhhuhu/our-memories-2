import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';

const isLocal = (url: string) =>
  ['localhost', '127.0.0.1'].includes(new URL(url).hostname);

/** Email through any SMTP server (SMTP_* in backend/.env). */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly smtp?: Transporter;
  private readonly from?: string;

  constructor(config: ConfigService) {
    const host = config.get<string>('SMTP_HOST');
    if (!host) return;
    const port = Number(config.get<string>('SMTP_PORT') || 587);
    const user = config.get<string>('SMTP_USER');
    this.from = config.get<string>('MAIL_FROM') || user;
    this.smtp = createTransport({
      host,
      port,
      secure: port === 465,
      // Never send the password or the link in the clear (port 587 upgrades to TLS).
      requireTLS: port !== 465 && !['localhost', '127.0.0.1'].includes(host),
      auth: user ? { user, pass: config.get<string>('SMTP_PASS') } : undefined,
    });
  }

  async sendPasswordReset(to: string, url: string) {
    if (!this.smtp) {
      // The link is as good as a password, so it is only shown on your own computer.
      if (process.env.NODE_ENV !== 'production' && isLocal(url))
        this.logger.warn(`Email is not set up. Password reset link: ${url}`);
      else
        this.logger.warn(
          'Email is not set up (SMTP_HOST), so no password reset link was sent',
        );
      return;
    }
    await this.smtp.sendMail({
      from: this.from,
      to,
      subject: 'Set a new password for Our Memories',
      text: `Open this link to set a new password:\n\n${url}\n\nIt works once, for 30 minutes. If you didn't ask for it, ignore this email: nothing changes.`,
    });
  }
}
