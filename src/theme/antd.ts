import type { ThemeConfig } from 'antd';

export const draftlyAntdTheme: ThemeConfig = {
  token: {
    colorPrimary: '#2846F5',
    colorInfo: '#2846F5',
    colorSuccess: '#10B981',
    colorWarning: '#F59E0B',
    colorError: '#F43F5E',
    colorText: '#0F1222',
    colorTextSecondary: '#6B7280',
    colorBorder: '#E7E8EC',
    colorBgContainer: '#FFFFFF',
    colorBgLayout: '#F8F8F6',
    borderRadius: 12,
    borderRadiusLG: 16,
    borderRadiusSM: 10,
    controlHeight: 44,
    fontFamily: 'var(--font-jakarta), "Segoe UI", system-ui, sans-serif',
    fontSize: 15,
    motionDurationMid: '0.18s',
    motionDurationFast: '0.15s',
    boxShadow: '0 1px 2px rgba(16, 24, 40, 0.04)',
    boxShadowSecondary: '0 8px 24px rgba(16, 24, 40, 0.06)',
  },
  components: {
    Button: {
      controlHeight: 44,
      paddingContentHorizontal: 16,
      fontWeight: 600,
      borderRadius: 12,
      primaryShadow: 'none',
      defaultShadow: 'none',
    },
    Input: {
      controlHeight: 44,
      borderRadius: 12,
      paddingBlock: 8,
      activeBorderColor: '#2846F5',
      hoverBorderColor: '#2846F5',
      activeShadow: '0 0 0 3px rgba(40, 70, 245, 0.12)',
    },
    Select: {
      controlHeight: 44,
      borderRadius: 12,
    },
    Form: {
      labelColor: '#0F1222',
      labelFontSize: 13,
      itemMarginBottom: 16,
    },
    Alert: {
      borderRadiusLG: 12,
    },
    Drawer: {
      borderRadiusLG: 14,
    },
    Layout: {
      headerBg: '#FFFFFF',
      bodyBg: '#F8F8F6',
      siderBg: '#2846F5',
    },
  },
};
