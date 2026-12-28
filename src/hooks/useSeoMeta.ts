import { useEffect } from 'react'
import { buildAbsoluteUrl, DEFAULT_OG_IMAGE, SeoMetaOptions } from '../lib/seo'

function setMetaTag(attrName: 'name' | 'property', attrValue: string, content: string) {
  let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`) as HTMLMetaElement | null
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attrName, attrValue)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function setCanonicalLink(href: string) {
  let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', 'canonical')
    document.head.appendChild(el)
  }
  el.setAttribute('href', href)
}

export function useSeoMeta(options: SeoMetaOptions | null): void {
  const title = options?.title
  const description = options?.description
  const canonicalPath = options?.canonicalPath
  const ogImage = options?.ogImage
  const ogType = options?.ogType ?? 'website'
  const noIndex = options?.noIndex ?? false
  const jsonLdString = options?.jsonLd ? JSON.stringify(options.jsonLd) : ''

  useEffect(() => {
    if (!title || !description) return

    const canonicalUrl = buildAbsoluteUrl(canonicalPath || window.location.pathname)
    const imageUrl = ogImage || DEFAULT_OG_IMAGE

    document.title = title
    setMetaTag('name', 'description', description)
    setCanonicalLink(canonicalUrl)
    setMetaTag('name', 'robots', noIndex ? 'noindex,nofollow' : 'index,follow')

    setMetaTag('property', 'og:type', ogType)
    setMetaTag('property', 'og:url', canonicalUrl)
    setMetaTag('property', 'og:title', title)
    setMetaTag('property', 'og:description', description)
    setMetaTag('property', 'og:image', imageUrl)

    setMetaTag('name', 'twitter:card', 'summary_large_image')
    setMetaTag('name', 'twitter:title', title)
    setMetaTag('name', 'twitter:description', description)
    setMetaTag('name', 'twitter:image', imageUrl)

    const scriptId = 'oraza-jsonld'
    let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null
    if (jsonLdString) {
      if (!scriptEl) {
        scriptEl = document.createElement('script')
        scriptEl.id = scriptId
        scriptEl.type = 'application/ld+json'
        document.head.appendChild(scriptEl)
      }
      scriptEl.textContent = jsonLdString
    } else if (scriptEl) {
      scriptEl.remove()
    }
  }, [title, description, canonicalPath, ogImage, ogType, noIndex, jsonLdString])
}
