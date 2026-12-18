package ppt

import (
	"bytes"
	"encoding/json"
	"strconv"
	"strings"
)

type ExtractRequest struct {
	FileID        uint   `json:"fileId" binding:"required"`
	ExtractedText string `json:"extractedText"`
}

type ExtractResponse struct {
	Text      string   `json:"text"`
	Title     string   `json:"title"`
	Format    string   `json:"format"`
	Pages     int      `json:"pages"`
	CharCount int      `json:"charCount"`
	Warnings  []string `json:"warnings"`
	Cached    bool     `json:"cached,omitempty"`
}

type GenerateRequest struct {
	Title        string `json:"title"`
	Topic        string `json:"topic"`
	Audience     string `json:"audience"`
	SlideCount   int    `json:"slideCount"`
	Style        string `json:"style"`
	Language     string `json:"language"`
	Requirements string `json:"requirements"`
	SourceText   string `json:"sourceText"`
	SourceName   string `json:"sourceName"`
}

// UnmarshalJSON keeps generation compatible with older browser snapshots.
// In particular, slideCount may have been stored as "10" instead of 10, and
// earlier clients used theme/content/fileName aliases.
func (r *GenerateRequest) UnmarshalJSON(data []byte) error {
	data = bytes.TrimSpace(data)
	if len(data) == 0 {
		return json.Unmarshal(data, &struct{}{})
	}
	if data[0] == '"' {
		var wrapped string
		if err := json.Unmarshal(data, &wrapped); err != nil {
			return err
		}
		data = bytes.TrimSpace([]byte(wrapped))
	}

	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return err
	}
	value := func(keys ...string) json.RawMessage {
		for _, key := range keys {
			if candidate := bytes.TrimSpace(raw[key]); len(candidate) > 0 && string(candidate) != "null" {
				return candidate
			}
		}
		return nil
	}

	r.Title = looseString(value("title"))
	r.Topic = looseString(value("topic", "subject"))
	r.Audience = looseString(value("audience"))
	r.SlideCount = looseInt(value("slideCount", "pageCount", "slide_count"))
	r.Style = looseString(value("style", "theme"))
	r.Language = looseString(value("language"))
	r.Requirements = looseString(value("requirements", "requirement"))
	r.SourceText = looseString(value("sourceText", "source_text", "content"))
	r.SourceName = looseString(value("sourceName", "source_name", "fileName"))
	return nil
}

func looseString(raw json.RawMessage) string {
	raw = bytes.TrimSpace(raw)
	if len(raw) == 0 || string(raw) == "null" {
		return ""
	}
	var text string
	if raw[0] == '"' {
		if json.Unmarshal(raw, &text) == nil {
			return strings.TrimSpace(text)
		}
		return ""
	}
	if raw[0] == '[' || raw[0] == '{' {
		return ""
	}
	return strings.TrimSpace(string(raw))
}

func looseInt(raw json.RawMessage) int {
	text := looseString(raw)
	if text == "" {
		return 0
	}
	if number, err := strconv.ParseFloat(text, 64); err == nil {
		return int(number)
	}
	return 0
}

type SlideItem struct {
	Title       string `json:"title"`
	Description string `json:"description"`
	Value       string `json:"value"`
}

type Slide struct {
	ID           string      `json:"id"`
	Type         string      `json:"type"`
	Title        string      `json:"title"`
	Subtitle     string      `json:"subtitle"`
	Bullets      []string    `json:"bullets"`
	Items        []SlideItem `json:"items"`
	SpeakerNotes string      `json:"speakerNotes"`
}

type Deck struct {
	Title    string   `json:"title"`
	Subtitle string   `json:"subtitle"`
	Theme    string   `json:"theme"`
	Summary  string   `json:"summary"`
	Keywords []string `json:"keywords"`
	Slides   []Slide  `json:"slides"`
}

type Usage struct {
	PromptTokens     int    `json:"promptTokens"`
	CompletionTokens int    `json:"completionTokens"`
	Model            string `json:"model"`
}

type GenerateResponse struct {
	Deck   Deck  `json:"deck"`
	Usage  Usage `json:"usage"`
	Cached bool  `json:"cached,omitempty"`
}
