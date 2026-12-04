import { EMAIL_SENDER_NAME, EmailSender } from '../../../core/helpers/EmailSender'

describe('EmailSender branding', () => {
  it('utilise la marque ESA ECOLE dans les mails envoyés', () => {
    expect(EMAIL_SENDER_NAME).toBe('ESA ECOLE')
  })

  it('joint le QR étudiant au mail et échappe le nom dans le HTML', async () => {
    const sender = Object.create(EmailSender.prototype) as EmailSender
    ;(sender as any).transporter = {}
    const sendMail = jest.spyOn(sender as any, 'sendMail').mockResolvedValue(undefined)
    const qrCode = Buffer.from('qr-image')

    await sender.sendQrCodeEtudiant('etudiant@example.com', 'A & B <test>', qrCode)

    const mail = sendMail.mock.calls[0][0] as {
      to: string
      html: string
      attachments: Array<{ filename: string; content: Buffer; contentType: string }>
    }
    expect(mail.to).toBe('etudiant@example.com')
    expect(mail.html).toContain('A &amp; B &lt;test&gt;')
    expect(mail.attachments).toEqual([{
      filename: 'code-qr-etudiant.png',
      content: qrCode,
      contentType: 'image/png',
    }])
  })
})
