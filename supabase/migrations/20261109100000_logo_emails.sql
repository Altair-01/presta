-- Logo des e-mails dessiné en HTML (09/11/2026).
--
-- Le logo était une image distante (https://prestakonnect.com/icon-192.png). Beaucoup de webmails
-- (IONOS, Outlook) bloquent les images distantes par défaut : l'e-mail montrait un carré gris.
-- Le symbole est désormais construit en cellules de tableau (panse orange, disque jaune, jambe),
-- aux proportions de assets/brand/logo-symbole.svg : il s'affiche sans rien télécharger. Une
-- messagerie qui ignore les dégradés ou les coins arrondis le montre en orange uni.
-- Même logo dans supabase/templates/*.html (e-mails d'authentification, à recoller dans le tableau
-- de bord). Repris de 20261013130000_emails_charte_orange.sql ; seul l'en-tête change.

create or replace function public.email_html(langue text, titre text, intro text, details text[], bouton text, lien text, note text)
returns text
language sql
immutable
set search_path = public
as $$
  select '<!doctype html><html lang="' || case when langue = 'en' then 'en' else 'fr' end || '"><head><meta charset="utf-8">'
    || '<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>Presta Konnect</title></head>'
    || '<body style="margin:0;padding:0;background:#fffaf5;font-family:Inter,-apple-system,BlinkMacSystemFont,''Segoe UI'',Roboto,Helvetica,Arial,sans-serif;color:#35150f;">'
    || '<div style="display:none;max-height:0;overflow:hidden;">' || public.html_echappe(intro) || '</div>'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fffaf5;"><tr><td align="center" style="padding:32px 16px;">'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;">'
    || '<tr><td style="background:#ffffff;padding:20px 24px;border-bottom:1px solid #f3e6da;">'
    || '<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate;"><tr><td style="vertical-align:middle;padding:0;"><table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate;" aria-hidden="true"><tr><td colspan="2" width="25" height="20" bgcolor="#FF8A40" style="width:25px;height:20px;padding:0;border-radius:10px 10px 10px 0;background-color:#FF8A40;background-image:radial-gradient(circle at 7px 8px,#FFCA57 0,#FFCA57 8.5px,rgba(255,202,87,0) 9px),linear-gradient(135deg,#FF9F43,#FF6B3D);font-size:0;line-height:0;">&nbsp;</td></tr><tr><td width="11" height="10" bgcolor="#F25A2F" style="width:11px;height:10px;padding:0;border-radius:0 0 6px 6px;background-color:#F25A2F;background-image:linear-gradient(180deg,#F8673A,#F04E2A);font-size:0;line-height:0;">&nbsp;</td><td width="14" height="10" style="width:14px;height:10px;padding:0;font-size:0;line-height:0;">&nbsp;</td></tr></table></td><td style="vertical-align:middle;padding:0 0 0 10px;color:#35150f;font-size:19px;font-weight:800;letter-spacing:-0.02em;">Presta Konnect</td></tr></table></td></tr>'
    || '<tr><td style="padding:28px 24px;">'
    || '<h1 style="margin:0 0 12px;font-size:24px;line-height:1.25;">' || public.html_echappe(titre) || '</h1>'
    || '<p style="margin:0 0 18px;font-size:16px;line-height:1.55;color:#5f4a40;">' || public.html_echappe(intro) || '</p>'
    || coalesce('<div style="margin:0 0 22px;padding:14px 16px;background:#fff4e6;border-radius:12px;font-size:15px;line-height:1.6;">'
         || (select string_agg(public.html_echappe(d), '<br>' order by n)
               from unnest(details) with ordinality as x(d, n)
              where nullif(btrim(d), '') is not null)
         || '</div>', '')
    || '<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#ff7a3f;background-image:linear-gradient(90deg,#ff9f43,#ff6b3d);border-radius:999px;">'
    || '<a href="' || public.html_echappe(lien) || '" style="display:inline-block;padding:14px 24px;color:#35150f;font-size:16px;font-weight:700;text-decoration:none;">'
    || public.html_echappe(bouton) || '</a></td></tr></table>'
    || coalesce('<p style="margin:22px 0 0;font-size:14px;line-height:1.55;color:#80665b;">' || public.html_echappe(nullif(note, '')) || '</p>', '')
    || '</td></tr></table>'
    || '<p style="margin:20px 0 0;font-size:12px;line-height:1.5;color:#80665b;">Presta Konnect · '
    || '<a href="mailto:contact@prestakonnect.com" style="color:#80665b;">contact@prestakonnect.com</a></p>'
    || '</td></tr></table></body></html>';
$$;
