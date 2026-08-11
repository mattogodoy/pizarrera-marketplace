import { formatPriceEur } from './format';

type Tpl = { subject: string; html: string; text: string };

export function signupAcknowledgementEmail(args: { name: string }): Tpl {
  const subject = 'Tu cuenta en La Pizarrera';
  const body = `Hola ${args.name},\n\nRecibimos tu solicitud. Te avisaremos por correo cuando un administrador apruebe tu cuenta.\n\n— La Pizarrera`;
  return {
    subject,
    text: body,
    html: `<p>Hola <strong>${escapeHtml(args.name)}</strong>,</p><p>Recibimos tu solicitud. Te avisaremos por correo cuando un administrador apruebe tu cuenta.</p><p>— La Pizarrera</p>`,
  };
}

export function newSignupAdminEmail(args: {
  userName: string;
  userEmail: string;
  approvalUrl: string;
}): Tpl {
  const subject = `Nueva solicitud: ${args.userName}`;
  const text = `Un nuevo usuario quiere unirse a La Pizarrera.\nNombre: ${args.userName}\nEmail: ${args.userEmail}\nRevisa la solicitud: ${args.approvalUrl}`;
  const html = `<p>Un nuevo usuario quiere unirse a La Pizarrera.</p><p><strong>Nombre:</strong> ${escapeHtml(args.userName)}<br><strong>Email:</strong> ${escapeHtml(args.userEmail)}</p><p><a href="${escapeHtml(args.approvalUrl)}">Revisar la solicitud</a></p>`;
  return { subject, text, html };
}

export function accountApprovedEmail(args: { name: string; loginUrl: string }): Tpl {
  const subject = 'Tu cuenta fue aprobada';
  const text = `Hola ${args.name},\n\nTu cuenta en La Pizarrera fue aprobada. Ya puedes iniciar sesión: ${args.loginUrl}`;
  const html = `<p>Hola <strong>${escapeHtml(args.name)}</strong>,</p><p>Tu cuenta fue aprobada. Ya puedes iniciar sesión.</p><p><a href="${escapeHtml(args.loginUrl)}">Entrar</a></p>`;
  return { subject, text, html };
}

export function accountRejectedEmail(args: { name: string; note?: string }): Tpl {
  const subject = 'Sobre tu solicitud en La Pizarrera';
  const extra = args.note ? `\n\nNota del administrador: ${args.note}` : '';
  const text = `Hola ${args.name},\n\nLamentamos avisarte que tu solicitud no fue aprobada.${extra}`;
  const html = `<p>Hola <strong>${escapeHtml(args.name)}</strong>,</p><p>Lamentamos avisarte que tu solicitud no fue aprobada.</p>${args.note ? `<p><em>${escapeHtml(args.note)}</em></p>` : ''}`;
  return { subject, text, html };
}

export function newListingEmail(args: {
  listingTitle: string;
  listingUrl: string;
  kindLabel: string; // e.g. "producto" or "servicio"
  ownerName: string;
}): Tpl {
  const subject = `Nuevo ${args.kindLabel} en La Pizarrera: ${args.listingTitle}`;
  const text = `${args.ownerName} acaba de publicar un nuevo ${args.kindLabel} en La Pizarrera:\n\n${args.listingTitle}\n\nMíralo aquí: ${args.listingUrl}\n\nPuedes desactivar estos avisos desde tu perfil.`;
  const html = `<p><strong>${escapeHtml(args.ownerName)}</strong> acaba de publicar un nuevo ${escapeHtml(args.kindLabel)} en La Pizarrera:</p><p><strong>${escapeHtml(args.listingTitle)}</strong></p><p><a href="${escapeHtml(args.listingUrl)}">Ver la publicación</a></p><p style="color:#5a6b62;font-size:12px">Puedes desactivar estos avisos desde tu perfil.</p>`;
  return { subject, text, html };
}

export function priceDropEmail(args: {
  listingTitle: string;
  listingUrl: string;
  oldPriceCents: number;
  newPriceCents: number; // 0 means the neighbour is now giving it away
}): Tpl {
  const subject = `Bajada de precio: ${args.listingTitle}`;
  const from = formatPriceEur(args.oldPriceCents);
  const to = args.newPriceCents === 0 ? 'gratis' : formatPriceEur(args.newPriceCents);
  const gift = args.newPriceCents === 0 ? ' Ahora se regala.' : '';
  const text = `${args.listingTitle} ha bajado de precio: de ${from} a ${to}.${gift}\n\nMíralo aquí: ${args.listingUrl}\n\nPuedes desactivar estos avisos desde tu perfil.`;
  const html = `<p><strong>${escapeHtml(args.listingTitle)}</strong> ha bajado de precio: de ${escapeHtml(from)} a ${escapeHtml(to)}.${gift}</p><p><a href="${escapeHtml(args.listingUrl)}">Ver la publicación</a></p><p style="color:#5a6b62;font-size:12px">Puedes desactivar estos avisos desde tu perfil.</p>`;
  return { subject, text, html };
}

export function passwordResetEmail(args: { name: string; resetUrl: string }): Tpl {
  const subject = 'Restablecer tu contraseña';
  const text = `Hola ${args.name},\n\nRecibimos una solicitud para restablecer tu contraseña en La Pizarrera. Úsalo dentro de una hora: ${args.resetUrl}\n\nSi no fuiste tú, ignora este correo.`;
  const html = `<p>Hola <strong>${escapeHtml(args.name)}</strong>,</p><p>Recibimos una solicitud para restablecer tu contraseña en La Pizarrera. El siguiente enlace es válido durante una hora:</p><p><a href="${escapeHtml(args.resetUrl)}">Restablecer contraseña</a></p><p>Si no fuiste tú, puedes ignorar este correo.</p>`;
  return { subject, text, html };
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
