package runtimeapi

import (
	"bufio"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestStreamReconnect(t *testing.T) {
	handler, err := NewHandler("")
	if err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(handler)
	defer srv.Close()
	client := &http.Client{Timeout: 4 * time.Second}
	firstLine := func(last string) string {
		req, _ := http.NewRequest("GET", srv.URL+"/api/events/stream", nil)
		req.Header.Set("Last-Event-ID", last)
		res, err := client.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		line, err := bufio.NewReader(res.Body).ReadString('\n')
		if err != nil {
			t.Fatal(err)
		}
		return strings.TrimSpace(line)
	}
	id := strings.TrimPrefix(firstLine(""), "id: ")
	if !strings.HasSuffix(id, ".0") || firstLine(id) != ": heartbeat" {
		t.Fatal(id)
	}
	postJSONForTest(t, handler, "/api/ingest", map[string]any{"lines": []string{"one", "two"}}, 200)
	if firstLine(id) != "id: "+strings.TrimSuffix(id, ".0")+".2" {
		t.Fatal("missed offline batch")
	}
	postJSONForTest(t, handler, "/api/demo/reset", map[string]any{}, 200)
	if firstLine(id) == "id: "+id {
		t.Fatal("reset reused revision")
	}
}
