import React, { useEffect, useState } from 'react';
import { AppSettings, CapturedItem } from './types';
import { useGeolocation } from './hooks/useGeolocation';
import { CameraViewfinder } from './components/CameraViewfinder';
import { AIStudioEditor } from './components/AIStudioEditor';
import { SmartRollGallery } from './components/SmartRollGallery';
import { SettingsSheet } from './components/SettingsSheet';

const DEFAULT_SETTINGS: AppSettings = {
  leftHanded: false,
  hapticsEnabled: true,
  audioFocusEnabled: true,
  aiCompositionEnabled: true,
  showHistogram: true,
  showGrid: false,
  deviceTierOverride: 'auto',
  watermark: {
    enabled: true,
    showCoordinates: true,
    showLocationName: true,
    showDateTime: true,
    showDeviceName: true,
    showProfileBadge: true,
    showExif: true,
    style: 'minimal-hud',
    customDeviceName: 'iPhone 20 Pro Max',
    showLogo: false,
    logoDataUrl: '',
    showProjectName: false,
    projectName: '',
    showNote: false,
    customNote: '',
    useCustomStamp: false,
    customLocationName: '',
    customLatitude: '',
    customLongitude: '',
    customDateTime: ''
  },
  aiCloudProvider: 'local',
  geminiApiKey: '',
  openaiApiKey: '',
  enableDirectImageGen: false
};

const STORAGE_SETTINGS_KEY = 'cameraai_ltd_settings_v3';

export default function App() {
  const geo = useGeolocation();

  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SETTINGS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_SETTINGS,
          ...parsed,
          watermark: { ...DEFAULT_SETTINGS.watermark, ...(parsed.watermark || {}) }
        };
      }
    } catch {
      // Bỏ qua lỗi bộ nhớ cục bộ
    }
    return DEFAULT_SETTINGS;
  });

  const [items, setItems] = useState<CapturedItem[]>([]);
  const [editingItem, setEditingItem] = useState<CapturedItem | null>(null);
  const [showGallery, setShowGallery] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Bỏ qua lỗi bộ nhớ cục bộ
    }
  }, [settings]);

  const handleCaptureComplete = (item: CapturedItem) => {
    setItems((prev) => [item, ...prev]);
  };

  const handleSaveEdited = (updated: CapturedItem) => {
    setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
    setEditingItem(updated);
  };

  const handleDeleteItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
    if (editingItem?.id === id) setEditingItem(null);
  };

  return (
    <div className="app-shell">
      <div className="phone-stage">
        <CameraViewfinder
          settings={settings}
          geo={geo}
          latestItem={items[0] ?? null}
          onCaptureComplete={handleCaptureComplete}
          onOpenEditor={(item) => {
            setShowGallery(false);
            setEditingItem(item);
          }}
          onOpenGallery={() => setShowGallery(true)}
          onOpenSettings={() => setShowSettings(true)}
          onUpdateWatermark={(nextWatermark) =>
            setSettings((s) => ({ ...s, watermark: nextWatermark }))
          }
          onToggleHistogram={() =>
            setSettings((s) => ({ ...s, showHistogram: !s.showHistogram }))
          }
        />

        {showGallery && (
          <SmartRollGallery
            items={items}
            onClose={() => setShowGallery(false)}
            onEditItem={(item) => {
              setShowGallery(false);
              setEditingItem(item);
            }}
            onDeleteItem={handleDeleteItem}
          />
        )}

        {editingItem && (
          <AIStudioEditor
            item={editingItem}
            settings={settings}
            onUpdateSettings={setSettings}
            onBack={() => setEditingItem(null)}
            onSaveEdited={handleSaveEdited}
          />
        )}

        {showSettings && (
          <SettingsSheet
            settings={settings}
            geo={geo}
            onChange={setSettings}
            onClose={() => setShowSettings(false)}
          />
        )}
      </div>
    </div>
  );
}
