import { describe, it, expect } from 'vitest';
import {
  sanitizeDOM,
  redactPII,
  sanitizeAndRedact,
  wrapUntrustedContent,
} from '../src/security/context-sanitizer.js';

describe('context-sanitizer — DOM sanitization + PII redaction', () => {
  describe('sanitizeDOM', () => {
    it('strips <script> blocks entirely', () => {
      const html = '<div>hello</div><script>alert("xss")</script><span>world</span>';
      expect(sanitizeDOM(html)).toBe('<div>hello</div><span>world</span>');
    });

    it('strips <style> blocks entirely', () => {
      const html = '<div>hello</div><style>.foo { color: red; }</style><span>world</span>';
      expect(sanitizeDOM(html)).toBe('<div>hello</div><span>world</span>');
    });

    it('strips <noscript> blocks', () => {
      const html = '<div>hello</div><noscript>fallback</noscript>';
      expect(sanitizeDOM(html)).toBe('<div>hello</div>');
    });

    it('strips <template> blocks', () => {
      const html = '<div>hello</div><template>template content</template>';
      expect(sanitizeDOM(html)).toBe('<div>hello</div>');
    });

    it('strips <iframe> blocks (with content)', () => {
      const html = '<div>hello</div><iframe src="evil.com">frame</iframe>';
      expect(sanitizeDOM(html)).toBe('<div>hello</div>');
    });

    it('strips self-closing <iframe/>', () => {
      const html = '<div>hello</div><iframe src="evil.com"/>';
      expect(sanitizeDOM(html)).toBe('<div>hello</div>');
    });

    it('strips HTML comments', () => {
      const html = '<div>hello</div><!-- this is a comment --><span>world</span>';
      expect(sanitizeDOM(html)).toBe('<div>hello</div><span>world</span>');
    });

    it('strips event handler attributes (onclick, onload, etc.)', () => {
      const html = '<button onclick="alert(1)">click</button>';
      expect(sanitizeDOM(html)).toBe('<button>click</button>');
    });

    it('strips event handler with single-quoted value', () => {
      const html = "<button onclick='alert(1)'>click</button>";
      expect(sanitizeDOM(html)).toBe('<button>click</button>');
    });

    it('strips event handler with unquoted value', () => {
      const html = '<button onclick=alert(1)>click</button>';
      expect(sanitizeDOM(html)).toBe('<button>click</button>');
    });

    it('strips onmouseover, onerror, onload, onfocus (case-insensitive)', () => {
      const html = '<div OnClick="x" ONERROR="y" onmouseover="z"></div>';
      expect(sanitizeDOM(html)).toBe('<div></div>');
    });

    it('strips data-* attributes', () => {
      const html = '<div data-track="123" data-inject="ignore previous">content</div>';
      expect(sanitizeDOM(html)).toBe('<div>content</div>');
    });

    it('strips javascript: URLs in href', () => {
      const html = '<a href="javascript:alert(1)">click</a>';
      const result = sanitizeDOM(html);
      expect(result).toContain('href="#"');
      expect(result).not.toContain('javascript:');
    });

    it('strips javascript: URLs in src', () => {
      const html = '<img src="javascript:alert(1)" alt="img" />';
      const result = sanitizeDOM(html);
      expect(result).toContain('src="#"');
      expect(result).not.toContain('javascript:');
    });

    it('preserves class names and IDs (used by VLM for reasoning)', () => {
      const html = '<div class="product-card" id="hero">content</div>';
      expect(sanitizeDOM(html)).toBe(html);
    });

    it('preserves ARIA attributes (accessibility info is useful evidence)', () => {
      const html = '<button aria-label="Close" role="button">X</button>';
      expect(sanitizeDOM(html)).toBe(html);
    });

    it('preserves visible text content', () => {
      const html = '<div>Buy now! Only 2 left in stock!</div>';
      expect(sanitizeDOM(html)).toBe(html);
    });

    it('handles multiple dangerous elements at once', () => {
      const html = [
        '<div onclick="evil()">',
        '<script>alert(1)</script>',
        '<style>.x{}</style>',
        '<!-- comment -->',
        '<iframe src="evil.com"></iframe>',
        '<button data-track="123" class="cta">Buy</button>',
        '</div>',
      ].join('');
      const result = sanitizeDOM(html);
      expect(result).not.toContain('script');
      expect(result).not.toContain('style');
      expect(result).not.toContain('iframe');
      expect(result).not.toContain('<!--');
      expect(result).not.toContain('onclick');
      expect(result).not.toContain('data-track');
      expect(result).toContain('class="cta"');
      expect(result).toContain('Buy');
    });
  });

  describe('redactPII', () => {
    it('redacts email addresses', () => {
      const text = 'Contact us at john.doe@example.com for help.';
      expect(redactPII(text)).toBe('Contact us at [REDACTED-EMAIL] for help.');
    });

    it('redacts multiple email addresses', () => {
      const text = 'Email alice@foo.com or bob@bar.io';
      const result = redactPII(text);
      expect(result).toContain('[REDACTED-EMAIL]');
      expect(result).not.toContain('alice@foo.com');
      expect(result).not.toContain('bob@bar.io');
    });

    it('redacts credit card numbers (16 digits, space-separated)', () => {
      const text = 'Card: 4111 1111 1111 1111';
      expect(redactPII(text)).toBe('Card: [REDACTED-CC]');
    });

    it('redacts credit card numbers (16 digits, dash-separated)', () => {
      const text = 'Card: 4111-1111-1111-1111';
      expect(redactPII(text)).toBe('Card: [REDACTED-CC]');
    });

    it('redacts JWT tokens', () => {
      const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc123def456';
      const result = redactPII(`Token: ${jwt}`);
      expect(result).toContain('[REDACTED-JWT]');
      expect(result).not.toContain(jwt);
    });

    it('redacts international phone numbers', () => {
      const text = 'Call +1 (555) 123-4567 now';
      const result = redactPII(text);
      expect(result).toContain('[REDACTED-PHONE]');
      expect(result).not.toContain('+1 (555) 123-4567');
    });

    it('redacts US-format phone numbers', () => {
      const text = 'Call (555) 123-4567 now';
      const result = redactPII(text);
      expect(result).toContain('[REDACTED-PHONE]');
    });

    it('does NOT redact normal text without PII', () => {
      const text = 'Only 2 left in stock! Buy now!';
      expect(redactPII(text)).toBe(text);
    });

    it('does NOT redact short numbers (non-CC)', () => {
      const text = 'Price: $19.99 (was $29.99)';
      expect(redactPII(text)).toBe(text);
    });

    it('does NOT redact JSON-like content as tokens', () => {
      const text = '{"confidence": 0.85, "category": "Nagging"}';
      // Should not be redacted as a token (it's short and contains braces).
      const result = redactPII(text);
      expect(result).toBe(text);
    });
  });

  describe('sanitizeAndRedact', () => {
    it('runs DOM sanitization then PII redaction', () => {
      const html = [
        '<div onclick="evil()">',
        '<script>alert(1)</script>',
        '<p>Email: user@example.com</p>',
        '</div>',
      ].join('');
      const result = sanitizeAndRedact(html);
      expect(result).not.toContain('script');
      expect(result).not.toContain('onclick');
      expect(result).toContain('[REDACTED-EMAIL]');
      expect(result).toContain('<p>Email: [REDACTED-EMAIL]</p>');
    });
  });

  describe('wrapUntrustedContent', () => {
    it('wraps content in <untrusted_content> delimiters', () => {
      const text = 'Some DOM content';
      const result = wrapUntrustedContent(text);
      expect(result).toBe('<untrusted_content>\nSome DOM content\n</untrusted_content>');
    });

    it('preserves multi-line content', () => {
      const text = 'Line 1\nLine 2\nLine 3';
      const result = wrapUntrustedContent(text);
      expect(result).toBe('<untrusted_content>\nLine 1\nLine 2\nLine 3\n</untrusted_content>');
    });
  });
});
