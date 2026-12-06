import type {ReactNode} from 'react';
import {lazy, Suspense} from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Layout from '@theme/Layout';

const LonghornDashboard = lazy(() => import('../components/LonghornDashboard/Dashboard'));

export default function LonghornTest(): ReactNode {
  return (
    <Layout title="Longhorn test" description="Longhorn health snapshot built with React Flow">
      <BrowserOnly fallback={<p className="container margin-vert--lg">Loading…</p>}>
        {() => (
          <Suspense fallback={<p className="container margin-vert--lg">Loading…</p>}>
            <LonghornDashboard />
          </Suspense>
        )}
      </BrowserOnly>
    </Layout>
  );
}
