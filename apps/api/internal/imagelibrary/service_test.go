package imagelibrary

import "testing"

func TestImageExtension(t *testing.T) {
	cases := map[string]string{
		"image/jpeg": ".jpg",
		"image/png":  ".png",
		"image/gif":  ".gif",
		"image/webp": ".webp",
		"image/bmp":  ".bmp",
	}
	for mime, want := range cases {
		got, ok := imageExtension(mime)
		if !ok || got != want {
			t.Fatalf("imageExtension(%q) = %q, %v; want %q", mime, got, ok, want)
		}
	}
	if _, ok := imageExtension("application/pdf"); ok {
		t.Fatal("pdf must not be accepted as an image")
	}
}

func TestNormalizeFileName(t *testing.T) {
	if got := normalizeFileName("../../secret/image.png", ".png"); got != "image.png" {
		t.Fatalf("path traversal must be stripped, got %q", got)
	}
	if got := normalizeFileName("", ".png"); got != "image.png" {
		t.Fatalf("empty name fallback = %q", got)
	}
}
