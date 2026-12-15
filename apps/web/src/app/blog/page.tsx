import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PageIntro } from "@/components/page-intro";
import { PageFeaturedImage } from "@/components/page-featured-image";
import { cmsRobots, getPublicBlogPosts, getPublicPage } from "@/lib/public-cms";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublicPage("blog");
  return { title: page?.seo?.title ?? page?.title ?? "Blog", description: page?.seo?.description ?? page?.description ?? "Ideas and updates from Imperiial.tech.", alternates: { canonical: page?.seo?.canonicalUrl ?? "/blog" }, robots: cmsRobots(page?.seo?.robots), openGraph: page?.seo?.openGraphImageUrl ? { images: [page.seo.openGraphImageUrl] } : undefined };
}

export default async function BlogPage() {
  const [posts, page] = await Promise.all([getPublicBlogPosts(), getPublicPage("blog")]);
  return <>
    <PageIntro eyebrow="Ideas & updates" title={page?.title ?? "The Imperiial.tech Blog"} description={page?.description ?? "Notes on product thinking, design and technology."} />
    <PageFeaturedImage src={page?.featuredImageUrl} alt={page?.title ?? "The Imperiial.tech Blog"} />
    <section className="section-block"><div className="container">
      {posts.length ? <div className="blog-grid">{posts.map((post) => <article className="blog-card" key={post.id}>
        {post.featuredImageUrl && <Link className="blog-card-image" href={`/blog/${post.slug}`} aria-label={`Read ${post.title}`}><Image src={post.featuredImageUrl} alt="" fill sizes="(max-width: 720px) 100vw, 33vw" unoptimized /></Link>}
        <p className="eyebrow">{post.category?.name ?? "Article"}{post.publishedAt ? ` · ${new Date(post.publishedAt).toLocaleDateString()}` : ""}</p>
        <h2><Link href={`/blog/${post.slug}`}>{post.title}</Link></h2><p>{post.excerpt}</p>
        {post.tags.length > 0 && <ul className="tag-list">{post.tags.map((tag) => <li key={tag.slug}>{tag.name}</li>)}</ul>}
        <small className="blog-author">By {post.author}</small>
        <Link className="text-link" href={`/blog/${post.slug}`}>Read article <span aria-hidden="true">↗</span></Link>
      </article>)}</div> : <div className="blog-empty"><h2>New articles are on the way.</h2><p>Published articles from Imperiial.tech will appear here.</p></div>}
    </div></section>
  </>;
}
