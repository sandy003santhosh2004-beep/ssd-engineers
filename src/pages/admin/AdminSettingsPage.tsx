import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Image as ImageIcon, Save, Trash2, Upload } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { updateCompanySettings, uploadLogo } from '../../lib/api';
import { errorMessage } from '../../lib/supabase';
import { validateEmail, validateMaxLength, validateName, validatePhone } from '../../lib/validation';

export function AdminSettingsPage() {
  const { company, refreshPublicData } = useAppData();

  const [companyName, setCompanyName] = useState(company.company_name);
  const [phone, setPhone] = useState(company.phone);
  const [whatsapp, setWhatsapp] = useState(company.whatsapp_number);
  const [email, setEmail] = useState(company.email ?? '');
  const [address, setAddress] = useState(company.address ?? '');
  const [logoUrl, setLogoUrl] = useState<string | null>(company.logo_url);

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setCompanyName(company.company_name);
    setPhone(company.phone);
    setWhatsapp(company.whatsapp_number);
    setEmail(company.email ?? '');
    setAddress(company.address ?? '');
    setLogoUrl(company.logo_url);
  }, [company]);

  async function handleLogoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr(null);
    setNotice(null);
    setUploading(true);
    try {
      const uploadedUrl = await uploadLogo(file);
      setLogoUrl(uploadedUrl);
      await updateCompanySettings({ logo_url: uploadedUrl });
      await refreshPublicData();
      setNotice('Company logo uploaded and published.');
    } catch (error) {
      setErr(errorMessage(error, 'Failed to upload logo image.'));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setNotice(null);

    const nameErr = validateName(companyName);
    const phoneErr = validatePhone(phone, true);
    const waErr = validatePhone(whatsapp, true);
    const emailErr = validateEmail(email, false);
    const addrErr = validateMaxLength(address, 500, 'Address');

    const firstError = nameErr || phoneErr || waErr || emailErr || addrErr;
    if (firstError) {
      setErr(firstError);
      return;
    }

    setSaving(true);
    try {
      await updateCompanySettings({
        company_name: companyName.trim(),
        phone: phone.trim(),
        whatsapp_number: whatsapp.trim(),
        email: email.trim() || null,
        address: address.trim() || null,
        logo_url: logoUrl,
      });
      await refreshPublicData();
      setNotice('Company contact details and WhatsApp settings saved.');
    } catch (error) {
      setErr(errorMessage(error, 'Failed to save company settings.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold uppercase text-navy-900">Company Settings</h2>
        <p className="text-sm text-steel-600">
          Update the official phone number, WhatsApp enquiry number, email, address, and company logo displayed across
          the website and downloadable PDF quotations.
        </p>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {err && (
        <div className="flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-900">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{err}</span>
        </div>
      )}

      {/* Logo Upload Card */}
      <div className="rounded-xl border border-steel-200 bg-white p-6 shadow-card">
        <h3 className="font-display text-lg font-bold uppercase text-navy-900">Company Logo</h3>
        <p className="mt-1 text-xs text-steel-600">
          PNG, JPG, or WebP up to 2 MB (stored in Supabase Storage <code>branding</code> bucket). Used in the website
          header, footer, and PDF quotations.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-4">
          <div className="flex h-20 w-44 items-center justify-center rounded-lg border border-steel-200 bg-steel-50 p-2">
            {logoUrl ? (
              <img src={logoUrl} alt="Company logo preview" className="max-h-16 max-w-full object-contain" />
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs text-steel-500">
                <ImageIcon className="h-4 w-4" />
                Default Brand Mark
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <label className="btn-navy cursor-pointer py-2 text-xs">
              <Upload className="h-3.5 w-3.5" />
              <span>{uploading ? 'Uploading...' : 'Upload Logo'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={uploading}
                onChange={handleLogoFile}
                className="sr-only"
              />
            </label>

            {logoUrl && (
              <button
                type="button"
                onClick={() => setLogoUrl(null)}
                className="btn-outline py-2 text-xs text-red-700 hover:border-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Revert to Default Mark</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Contact & WhatsApp Settings Form */}
      <form onSubmit={handleSave} className="space-y-4 rounded-xl border border-steel-200 bg-white p-6 shadow-card">
        <h3 className="font-display text-lg font-bold uppercase text-navy-900">Contact &amp; WhatsApp Details</h3>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="set-company" className="mb-1.5 block text-xs font-semibold uppercase text-steel-700">
              Company Name <span className="text-red-600">*</span>
            </label>
            <input
              id="set-company"
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="set-phone" className="mb-1.5 block text-xs font-semibold uppercase text-steel-700">
              Phone Number (Call Now) <span className="text-red-600">*</span>
            </label>
            <input
              id="set-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 90000 00000"
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="set-wa" className="mb-1.5 block text-xs font-semibold uppercase text-steel-700">
              WhatsApp Enquiry Number <span className="text-red-600">*</span>
            </label>
            <input
              id="set-wa"
              type="tel"
              required
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="+91 90000 00000"
              className="input-field"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="set-email" className="mb-1.5 block text-xs font-semibold uppercase text-steel-700">
              Sales Email Address
            </label>
            <input
              id="set-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="sales@primelinetrays.com"
              className="input-field"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="set-addr" className="mb-1.5 block text-xs font-semibold uppercase text-steel-700">
              Factory / Office Address
            </label>
            <textarea
              id="set-addr"
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Industrial Area / Works address (printed on Contact page and PDF quotations)"
              className="input-field"
            />
          </div>
        </div>

        <div className="flex justify-end border-t border-steel-200 pt-4">
          <button type="submit" disabled={saving} className="btn-primary">
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving Settings...' : 'Save Company Settings'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
