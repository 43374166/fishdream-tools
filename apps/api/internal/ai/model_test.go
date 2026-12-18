package ai

import (
	"reflect"
	"testing"
)

func TestTaskListColumnsAreExplicit(t *testing.T) {
	typeOfItem := reflect.TypeOf(TaskListItem{})
	required := map[string]string{
		"ID":             "column:id",
		"TaskType":       "column:task_type",
		"Title":          "column:title",
		"ReportMarkdown": "column:report_markdown",
		"CreatedAt":      "column:created_at",
	}
	for fieldName, expected := range required {
		field, ok := typeOfItem.FieldByName(fieldName)
		if !ok {
			t.Fatalf("missing field %s", fieldName)
		}
		if got := field.Tag.Get("gorm"); got != expected {
			t.Fatalf("%s gorm tag = %q, want %q", fieldName, got, expected)
		}
	}
}

func TestTaskStoresContractCacheKey(t *testing.T) {
	typeOfTask := reflect.TypeOf(Task{})
	field, ok := typeOfTask.FieldByName("CacheKey")
	if !ok {
		t.Fatal("missing CacheKey field")
	}
	if got := field.Tag.Get("gorm"); got != "size:64;index;column:cache_key" {
		t.Fatalf("CacheKey gorm tag = %q", got)
	}
}
