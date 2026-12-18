package reusecache

import "testing"

func TestHashKeyIsStableAndFieldScoped(t *testing.T) {
	first := HashKey("ppt", "主题", "内容", 10)
	second := HashKey("ppt", "主题", "内容", 10)
	different := HashKey("ppt", "主题", "另一份内容", 10)
	if len(first) != 64 || first != second {
		t.Fatalf("cache key is not stable: %q %q", first, second)
	}
	if first == different {
		t.Fatal("different payloads must not share cache key")
	}
}
