import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { PageIntro } from "@/components/page-intro";
import { MarkdownContent } from "@/components/markdown-content";
import { cmsRobots, getPublicBlogPost } from "@/lib/public-cms";

export const revalidate = 60;

type BlogArticlePageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: BlogArticlePageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublicBlogPost(slug);
  if (!post) return { title: "Article not found", robots: { index: false, follow: false } };
  return {
    title: post.seo?.title ?? post.title,
    description: post.seo?.description ?? post.excerpt,
    alternates: { canonical: post.seo?.canonicalUrl ?? `/blog/${post.slug}` },
    robots: cmsRobots(post.seo?.robots),
    openGraph: post.seo?.openGraphImageUrl ? { images: [post.seo.openGraphImageUrl] } : undefined,
  };
}

export default async function BlogArticlePage({ params }: BlogArticlePageProps) {
  const { slug } = await params;
  const post = await getPublicBlogPost(slug);
  if (!post) notFound();
  return <article className="blog-article">
    <PageIntro eyebrow={post.category?.name ?? "Imperiial.tech Blog"} title={post.title} description={post.excerpt} />
    <div className="container blog-article-meta"><span>By {post.author}</span>{post.publishedAt && <time dateTime={post.publishedAt}>{new Date(post.publishedAt).toLocaleDateString()}</time>}{post.tags.map((tag) => <span key={tag.slug}>{tag.name}</span>)}</div>
    {post.featuredImageUrl && <div className="container blog-article-image"><Image src={post.featuredImageUrl} alt="" fill sizes="100vw" priority unoptimized /></div>}
    <div className="container blog-article-body"><MarkdownContent content={post.content} /></div>
  </article>;
}
