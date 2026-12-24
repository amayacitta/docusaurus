import type {ReactNode} from 'react';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import Layout from '@theme/Layout';
import Heading from '@theme/Heading';

import styles from './index.module.css';

type Post = {
  title: string;
  permalink: string;
  date: string;
  category: string;
  tags: string[];
  image: string;
  summary: string;
};

const posts: Post[] = [
  {
    title: 'VCF 9.x ArgoCD OIDC without VCF-A',
    permalink: '/blog/vcf-9-x-argocd-oidc-without-vcf-a',
    date: 'Oct 23, 2026',
    category: 'VCF',
    tags: ['VCF', 'VKS', 'VMware'],
    image:
      'https://amayacitta.co.uk/wp-content/uploads/2026/10/image-34-1024x434.png',
    summary:
      'A quick post explaining how to configure OIDC on a standard ArgoCD instance when not using VCF-A, using the upstream ArgoCD operator and VCF Identity Broker.',
  },
  {
    title: 'VKS 9.1.1 via VCF-A with AVI Load Balancer',
    permalink: '/blog/vks-9-1-1-via-vcf-a-with-avi-load-balancer',
    date: 'Sep 22, 2026',
    category: 'VCF',
    tags: ['VCF', 'VKS', 'VPC'],
    image:
      'https://amayacitta.co.uk/wp-content/uploads/2026/09/image-113-1024x207.png',
    summary:
      'A modern end-to-end deployment of VKS clusters using VPC networking, AVI Load Balancer and VCF Automation All Apps — from NSX edges through to a running VKS cluster.',
  },
];

function HomepageHeader() {
  const {siteConfig} = useDocusaurusContext();
  return (
    <header className={styles.heroBanner}>
      <div className="container">
        <Heading as="h1" className={styles.heroTitle}>
          {siteConfig.tagline}
        </Heading>
        <p className={styles.heroSubtitle}>
          Insights and practical engineering notes on private cloud,
          Kubernetes, VMware Cloud Foundation, OpenShift, networking and
          real-world infrastructure.
        </p>
      </div>
    </header>
  );
}

function PostCard({post}: {post: Post}) {
  return (
    <article className={styles.card}>
      <Link to={post.permalink} className={styles.cardImage}>
        <img src={post.image} alt="" loading="lazy" />
        <span className={styles.category}>{post.category}</span>
      </Link>
      <div className={styles.cardBody}>
        <Heading as="h3" className={styles.cardTitle}>
          <Link to={post.permalink}>{post.title}</Link>
        </Heading>
        <div className={styles.meta}>
          <span>{post.date}</span>
          <span>{post.tags.map((t) => `#${t}`).join(', ')}</span>
        </div>
        <p>{post.summary}</p>
        <Link className={styles.readMore} to={post.permalink}>
          Read more
        </Link>
      </div>
    </article>
  );
}

export default function Home(): ReactNode {
  const {siteConfig} = useDocusaurusContext();
  return (
    <Layout title={siteConfig.tagline} description={siteConfig.tagline}>
      <HomepageHeader />
      <main className={styles.main}>
        <div className="container">
          <Heading as="h2" className={styles.sectionTitle}>
            Latest posts
          </Heading>
          <div className={styles.grid}>
            {posts.map((post) => (
              <PostCard key={post.permalink} post={post} />
            ))}
          </div>
        </div>
      </main>
    </Layout>
  );
}
