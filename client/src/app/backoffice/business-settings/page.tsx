'use client';

import { useEffect, useState } from 'react';
import { API_BASE_URL } from '@/lib/api';

interface BusinessSettings {
  businessName: string;
  address: string;
  phone: string;
  email: string;
  kraPin: string;
  receiptFooter: string;
  paperSize: '58mm' | '80mm';
}

const defaultSettings: BusinessSettings = {
  businessName: 'Eithermall',
  address: '',
  phone: '',
  email: '',
  kraPin: '',
  receiptFooter: 'Thank you for shopping with us!',
  paperSize: '80mm',
};

export default function BusinessSettingsPage() {
  const [settings, setSettings] = useState<BusinessSettings>(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadSettings() {
      try {
        const response = await fetch(`${API_BASE_URL}/business-settings`);

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || 'Failed to load business settings.');
        }

        setSettings({
          ...defaultSettings,
          ...result.settings,
        });
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Could not load business settings.'
        );
      } finally {
        setLoading(false);
      }
    }

    loadSettings();
  }, []);

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) {
    const { name, value } = e.target;

    setSettings(current => ({
      ...current,
      [name]: value,
    }));
  }

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setSaving(true);
    setMessage('');
    setError('');

    try {
      const token = localStorage.getItem('token');

      if (!token) {
        throw new Error('Your session has expired. Please log in again.');
      }

      const response = await fetch(`${API_BASE_URL}/business-settings`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(settings),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to save business settings.');
      }

      setSettings({
        ...defaultSettings,
        ...result.settings,
      });

      setMessage('Business settings saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save business settings.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="p-6 text-gray-600">Loading business settings...</div>;
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Business Settings</h1>
        <p className="text-gray-500 mt-1">
          Configure the business information displayed on POS receipts.
        </p>
      </div>

      <form onSubmit={handleSave} className="bg-white border rounded-xl p-6 space-y-6">
        <div>
          <h2 className="text-lg font-semibold">Business Information</h2>
          <p className="text-sm text-gray-500">
            These details will appear on printed receipts.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-sm font-medium mb-2">Business Name</label>
            <input
              name="businessName"
              value={settings.businessName}
              onChange={handleChange}
              className="w-full border rounded-lg p-3"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Phone Number</label>
            <input
              name="phone"
              value={settings.phone}
              onChange={handleChange}
              className="w-full border rounded-lg p-3"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Email Address</label>
            <input
              name="email"
              type="email"
              value={settings.email}
              onChange={handleChange}
              className="w-full border rounded-lg p-3"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">KRA PIN</label>
            <input
              name="kraPin"
              value={settings.kraPin}
              onChange={handleChange}
              className="w-full border rounded-lg p-3"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-sm font-medium mb-2">Business Address</label>
            <textarea
              name="address"
              value={settings.address}
              onChange={handleChange}
              rows={2}
              className="w-full border rounded-lg p-3"
            />
          </div>
        </div>

        <hr />

        <div>
          <h2 className="text-lg font-semibold">Receipt Settings</h2>
          <p className="text-sm text-gray-500">
            Configure the appearance and closing message of receipts.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-sm font-medium mb-2">Receipt Paper Size</label>
            <select
              name="paperSize"
              value={settings.paperSize}
              onChange={handleChange}
              className="w-full border rounded-lg p-3"
            >
              <option value="58mm">58mm</option>
              <option value="80mm">80mm</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">
              Receipt Footer Message
            </label>
            <textarea
              name="receiptFooter"
              value={settings.receiptFooter}
              onChange={handleChange}
              rows={2}
              className="w-full border rounded-lg p-3"
            />
          </div>
        </div>

        {message && <p className="text-green-700 text-sm">{message}</p>}

        {error && <p className="text-red-600 text-sm">{error}</p>}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="bg-blue-900 hover:bg-blue-800 disabled:opacity-60 text-white px-6 py-3 rounded-lg font-medium"
          >
            {saving ? 'Saving...' : 'Save Business Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
