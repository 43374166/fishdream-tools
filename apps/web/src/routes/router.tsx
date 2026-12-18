import React, { lazy } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';
import MainLayout from '@/Layout';
import withRoute from './withRoute';
import { GuestOnly, RequireAuth } from './guards';
import { startRouteProgress } from '@/components/RouteProgress';

const createLazyRoute = (
  importFn: () => Promise<{ default: React.ComponentType }>,
  retries = 3,
  delay = 1000
) =>
  lazy(() => {
    startRouteProgress();
    const attempt = async (attemptCount: number): Promise<{ default: React.ComponentType }> => {
      try {
        return await importFn();
      } catch (error) {
        if (attemptCount < retries) {
          await new Promise((resolve) => setTimeout(resolve, delay));
          return attempt(attemptCount + 1);
        }
        throw error;
      }
    };
    return attempt(1);
  });

const pages = {
  ContractManagement: createLazyRoute(() => import('../pages/ContractManagement')),
  ContractReview: createLazyRoute(() => import('../pages/AI/ContractReview')),
  MindMap: createLazyRoute(() => import('../pages/MindMap')),
  MarkdownImage: createLazyRoute(() => import('../pages/MarkdownImage')),
  MarkdownDocument: createLazyRoute(() => import('../pages/MarkdownDocument')),
  PptGenerator: createLazyRoute(() => import('../pages/PPTGenerator')),
  WechatArticle: createLazyRoute(() => import('../pages/WechatArticle')),
  DataAnalysis: createLazyRoute(() => import('../pages/DataAnalysis')),
  PhotoPlan: createLazyRoute(() => import('../pages/PhotoPlan')),
  PhotoPlanShare: createLazyRoute(() => import('../pages/PhotoPlan/SharePage')),
  VideoPlan: createLazyRoute(() => import('../pages/VideoPlan')),
  VideoPlanShare: createLazyRoute(() => import('../pages/VideoPlan/SharePage')),
  Feedback: createLazyRoute(() => import('../pages/Feedback')),
  GadgetsQrCode: createLazyRoute(() => import('../pages/Gadgets/QrCode')),
  GadgetsDateReminder: createLazyRoute(
    () => import('../pages/Gadgets/CalculateDate')
  ),
  GadgetsBigScreenText: createLazyRoute(
    () => import('../pages/Gadgets/BigScreenText')
  ),
  GadgetsCutoutGrid: createLazyRoute(
    () => import('../pages/Gadgets/CutoutGrid')
  ),
  Login: createLazyRoute(() => import('../pages/Auth/Login')),
  QQCallback: createLazyRoute(() => import('../pages/Auth/QQCallback')),
  Legal: createLazyRoute(() => import('../pages/Legal')),
  NotFound: createLazyRoute(() => import('../components/NotFound')),
  UserProfile: createLazyRoute(() => import('../pages/UserProfile')),
};

const routes: RouteObject[] = [
  {
    path: '/s/:token',
    element: withRoute(pages.PhotoPlanShare),
  },
  {
    path: '/vs/:token',
    element: withRoute(pages.VideoPlanShare),
  },
  {
    path: '/auth/login',
    element: <GuestOnly>{withRoute(pages.Login)}</GuestOnly>,
  },
  {
    path: '/auth/qq/callback',
    element: withRoute(pages.QQCallback),
  },
  {
    path: '/legal/terms',
    element: withRoute(pages.Legal),
  },
  {
    path: '/legal/privacy',
    element: withRoute(pages.Legal),
  },
  {
    path: '/',
    element: (
      <RequireAuth>
        <MainLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <Navigate to="/contracts" replace /> },
      { path: 'contracts', element: withRoute(pages.ContractManagement) },
      { path: 'contract-review', element: withRoute(pages.ContractReview) },
      { path: 'mind-map', element: withRoute(pages.MindMap) },
      { path: 'markdown-image', element: withRoute(pages.MarkdownImage) },
      { path: 'markdown-document', element: withRoute(pages.MarkdownDocument) },
      { path: 'ppt-generator', element: withRoute(pages.PptGenerator) },
      { path: 'wechat-article', element: withRoute(pages.WechatArticle) },
      { path: 'data-analysis', element: withRoute(pages.DataAnalysis) },
      { path: 'photo-plan', element: withRoute(pages.PhotoPlan) },
      { path: 'video-plan', element: withRoute(pages.VideoPlan) },
      { path: 'feedback', element: withRoute(pages.Feedback) },
      { path: 'website/message', element: <Navigate to="/feedback" replace /> },
      {
        path: 'gadgets',
        element: <Navigate to="/gadgets/qr-code" replace />,
      },
      {
        path: 'gadgets/qr-code',
        element: withRoute(pages.GadgetsQrCode),
      },
      {
        path: 'gadgets/date-reminder',
        element: withRoute(pages.GadgetsDateReminder),
      },
      {
        path: 'gadgets/big-screen-text',
        element: withRoute(pages.GadgetsBigScreenText),
      },
      {
        path: 'gadgets/cutout-grid',
        element: withRoute(pages.GadgetsCutoutGrid),
      },
      {
        path: 'membership',
        element: <Navigate to="/profile?tab=membership" replace />,
      },
      {
        path: 'contract-audit-records',
        element: <Navigate to="/contract-review?view=records" replace />,
      },
      {
        path: 'ai-history',
        element: <Navigate to="/contract-review?view=records" replace />,
      },
      { path: 'profile', element: withRoute(pages.UserProfile) },
    ],
  },
  { path: '*', element: withRoute(pages.NotFound) },
];

export default routes;
