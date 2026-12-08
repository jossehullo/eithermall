import { useEffect, useState } from 'react';
type PrinterSettings = {
  enabled: boolean;
  printerName: string;
  paperSize: '58mm' | '80mm';
  shopName: string;
  shopAddress: string;
  phoneNumber: string;
  receiptFooter: string;
};

const defaultPrinterSettings: PrinterSettings = {
  enabled: true,
  printerName: '',
  paperSize: '80mm',
  shopName: 'Eithermall',
  shopAddress: '',
  phoneNumber: '',
  receiptFooter: 'Thank you for shopping with us!',
};

type SettingsProps = {
  terminalId: string;
  onReregisterTerminal?: () => Promise<{
    success: boolean;
    status?: string | null;
    message: string;
  }>;
  registrationLoading: boolean;
  registrationStatus: string;
  isOnline: boolean;
  productSyncStatus: string;
  offlineSalesSyncStatus: string;
  offlineSalesSyncResult: {
    synced: number;
    failed: number;
  };
};

export default function Settings({
  terminalId,
  onReregisterTerminal,
  registrationLoading,
  registrationStatus,
  isOnline,
  productSyncStatus,
  offlineSalesSyncStatus,
  offlineSalesSyncResult,
}: SettingsProps) {
  const [printerSettings, setPrinterSettings] =
    useState<PrinterSettings>(defaultPrinterSettings);

  const [printerLoading, setPrinterLoading] = useState(true);
  const [availablePrinters, setAvailablePrinters] = useState<
    {
      name: string;
      displayName: string;
      isDefault: boolean;
      status: number;
    }[]
  >([]);

  const [printerDiscoveryStatus, setPrinterDiscoveryStatus] = useState('');
  const [printerSaveStatus, setPrinterSaveStatus] = useState('');

  useEffect(() => {
    async function loadPrinterSettings() {
      try {
        const savedSettings = await (window as any).electronAPI.getPrinterSettings();

        if (savedSettings) {
          setPrinterSettings({
            ...defaultPrinterSettings,
            ...savedSettings,
          });
        }
      } catch (error) {
        console.error('Failed to load printer settings:', error);
      } finally {
        setPrinterLoading(false);
      }
    }

    loadPrinterSettings();
  }, []);

  async function savePrinterSettings() {
    try {
      setPrinterSaveStatus('Saving...');

      const result = await (window as any).electronAPI.savePrinterSettings(
        printerSettings
      );

      if (result?.success) {
        setPrinterSaveStatus('Settings saved successfully.');
      } else {
        setPrinterSaveStatus(result?.error || 'Failed to save printer settings.');
      }
    } catch (error) {
      console.error('Failed to save printer settings:', error);
      setPrinterSaveStatus('Failed to save printer settings.');
    }
  }

  async function testPrint() {
    if (!printerSettings.printerName) {
      setPrinterSaveStatus('Please select a printer first.');
      return;
    }

    try {
      setPrinterSaveStatus('Testing printer...');

      const paperWidth = printerSettings.paperSize === '58mm' ? '54mm' : '74mm';

      const testReceipt = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <title>Printer Test</title>

  <style>
    @page {
      margin: 0;
    }

    * {
      box-sizing: border-box;
    }

    body {
      width: 100%;
      max-width: ${paperWidth};
      margin: 0 auto;
      padding: 2mm;
      font-family: Arial, sans-serif;
      text-align: center;
      color: #000;
      background: #fff;
      font-size: 12px;
    }

    h2 {
      font-size: 16px;
      margin: 8px 0;
    }

    p {
      margin: 6px 0;
    }
  </style>
</head>

<body>
  <h2>EITHERMALL SOLUTIONS</h2>
  <h2>PRINTER TEST</h2>

  <p>Congratulations!</p>

  <strong>Your printer is working well.</strong>

  <p>${printerSettings.printerName}</p>

  <p>Paper: ${printerSettings.paperSize}</p>
</body>
</html>
`;

      const result = await (window as any).electronAPI.printReceipt(
        testReceipt,
        printerSettings.printerName,
        printerSettings.paperSize
      );
      setPrinterSaveStatus(
        result?.success
          ? 'Test print successful. Your printer is working.'
          : result?.error || 'Test print failed. Check your printer.'
      );
    } catch (error) {
      console.error('Printer test failed:', error);
      setPrinterSaveStatus('Unable to test printer. Check its connection.');
    }
  }

  async function copyTerminalId() {
    try {
      await navigator.clipboard.writeText(terminalId);
      alert('Terminal ID copied successfully.');
    } catch {
      alert('Unable to copy Terminal ID.');
    }
  }

  async function handleReregisterTerminal() {
    if (!onReregisterTerminal || registrationLoading) return;

    try {
      const result = await onReregisterTerminal();

      if (!result.success) {
        console.warn(
          '[POS Registration]',
          result.message || 'Terminal registration could not be completed.'
        );
      }
    } catch (error) {
      console.error('Terminal registration failed:', error);
    }
  }

  return (
    <section className="settings-page">
      <div className="settings-header">
        <h2>POS Settings</h2>
        <p>Manage this workstation's configuration.</p>
      </div>

      <div className="settings-card">
        <div className="settings-card-header">
          <div>
            <h3>Terminal Information</h3>
            <p>Unique identification for this POS workstation.</p>
          </div>

          <span className="settings-status">Registered Device</span>
        </div>

        <div className="settings-field">
          <label>Terminal ID</label>

          <div className="settings-terminal-row">
            <input type="text" value={terminalId} readOnly />

            <button
              type="button"
              onClick={copyTerminalId}
              disabled={!terminalId || terminalId === 'Loading...'}
            >
              Copy ID
            </button>
          </div>

          <small>
            Keep this ID available when identifying or managing this workstation.
          </small>
          <div className="settings-field">
            <button
              type="button"
              onClick={handleReregisterTerminal}
              disabled={!onReregisterTerminal || registrationLoading}
            >
              {registrationLoading ? 'Checking Registration...' : 'Re-register Terminal'}
            </button>

            {registrationStatus && <small>{registrationStatus}</small>}

            <small>
              Check or restore this workstation's registration with the shop Gateway. Your
              existing Terminal ID will be retained.
            </small>
          </div>
        </div>
      </div>
      {/* PRINTER SETUP */}
      <div className="settings-card">
        <div className="settings-card-header">
          <div>
            <h3>Printer Setup</h3>
            <p>Configure this workstation's receipt printer and receipt details.</p>
          </div>

          <span className="settings-status">
            {printerSettings.enabled ? 'Enabled' : 'Disabled'}
          </span>
        </div>

        {printerLoading ? (
          <p>Loading printer settings...</p>
        ) : (
          <>
            <div className="settings-field">
              <label>
                <input
                  type="checkbox"
                  checked={printerSettings.enabled}
                  onChange={e =>
                    setPrinterSettings({
                      ...printerSettings,
                      enabled: e.target.checked,
                    })
                  }
                />
                Enable Receipt Printing
              </label>
            </div>

            <div className="settings-field">
              <label>Default Receipt Printer</label>
              <div className="settings-terminal-row">
                <select
                  value={printerSettings.printerName}
                  onChange={e =>
                    setPrinterSettings({
                      ...printerSettings,
                      printerName: e.target.value,
                    })
                  }
                >
                  <option value="">Select a printer</option>

                  {availablePrinters.map(printer => (
                    <option key={printer.name} value={printer.name}>
                      {printer.displayName || printer.name}
                      {printer.isDefault ? ' (Windows Default)' : ''}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={async () => {
                    setPrinterDiscoveryStatus('Detecting printers...');

                    try {
                      const printers = await (window as any).electronAPI.getPrinters();

                      setAvailablePrinters(printers);
                      setPrinterDiscoveryStatus(
                        printers.length > 0
                          ? `${printers.length} printer(s) detected.`
                          : 'No printers detected.'
                      );
                    } catch (error) {
                      console.error('Printer discovery failed:', error);
                      setPrinterDiscoveryStatus('Unable to detect printers.');
                    }
                  }}
                >
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={testPrint}
                  disabled={!printerSettings.printerName}
                >
                  Test Print
                </button>
              </div>

              {printerDiscoveryStatus && <small>{printerDiscoveryStatus}</small>}

              <small>
                Select a printer installed in Windows. Additional printer installation and
                configuration are managed through Windows Settings.
              </small>
              <div className="settings-field">
                <button
                  type="button"
                  onClick={savePrinterSettings}
                  disabled={printerLoading}
                >
                  Save Printer Settings
                </button>

                {printerSaveStatus && <small>{printerSaveStatus}</small>}
              </div>
            </div>
          </>
        )}
      </div>
      <div className="settings-card">
        <div className="settings-card-header">
          <div>
            <h3>Connection</h3>
            <p>Current connection status for this workstation.</p>
          </div>

          <span className="settings-status">{isOnline ? 'Connected' : 'Offline'}</span>
        </div>

        <div className="settings-field">
          <label>Internet Connection</label>

          <div className="settings-terminal-row">
            <input
              type="text"
              value={isOnline ? 'Internet Connected' : 'Offline Mode'}
              readOnly
            />
          </div>

          <small>This status reflects the existing connection state of the POS.</small>
        </div>
      </div>
      <div className="settings-card">
        <div className="settings-card-header">
          <div>
            <h3>Synchronization</h3>
            <p>Manage data synchronization for this workstation.</p>
          </div>

          <span className="settings-status">{productSyncStatus}</span>
        </div>

        <div className="settings-field">
          <label>Product Synchronization</label>

          <div className="settings-terminal-row">
            <input type="text" value="Use the Sync button in the POS header" readOnly />
          </div>

          <small>
            Synchronization is managed through the existing POS Sync function.
          </small>
        </div>
      </div>
      <div className="settings-card">
        <div className="settings-card-header">
          <div>
            <div className="settings-card">
              <div className="settings-card-header">
                <div>
                  <h3>Offline Sales Synchronization</h3>
                  <p>Monitor sales waiting to synchronize with Eithermall.</p>
                </div>

                <span className="settings-status">{offlineSalesSyncStatus}</span>
              </div>

              <div className="settings-field">
                <label>Successfully Synchronized</label>

                <div className="settings-terminal-row">
                  <input
                    type="text"
                    value={`${offlineSalesSyncResult.synced} sale(s)`}
                    readOnly
                  />
                </div>
              </div>

              <div className="settings-field">
                <label>Sales Still Pending</label>

                <div className="settings-terminal-row">
                  <input
                    type="text"
                    value={`${offlineSalesSyncResult.failed} sale(s)`}
                    readOnly
                  />
                </div>

                <small>
                  These sales could not be synchronized during the latest attempt.
                </small>
              </div>
            </div>
            <h3>System Information</h3>
            <p>Basic information about this POS workstation.</p>
          </div>

          <span className="settings-status">Workstation</span>
        </div>

        <div className="settings-field">
          <label>Terminal</label>

          <div className="settings-terminal-row">
            <input type="text" value={terminalId} readOnly />
          </div>

          <small>Unique identifier for this workstation.</small>
        </div>
      </div>
    </section>
  );
}
