// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

package main

import (
	"bytes"
	"encoding/json"
	"os"
	"reflect"
	"strings"
	"testing"
)

func TestStateShapeContract(t *testing.T) {
	b, err := os.ReadFile("testdata/state-shape.json")
	if err != nil {
		t.Fatalf("read state shape fixture: %v", err)
	}
	dec := json.NewDecoder(bytes.NewReader(b))
	dec.DisallowUnknownFields()
	var state State
	if err := dec.Decode(&state); err != nil {
		t.Fatalf("decode state shape fixture: %v", err)
	}
	var raw any
	if err := json.Unmarshal(b, &raw); err != nil {
		t.Fatalf("decode raw fixture: %v", err)
	}
	checkStructFields(t, reflect.TypeOf(state), raw, "state")
}

func checkStructFields(t *testing.T, rt reflect.Type, value any, path string) {
	t.Helper()
	for rt.Kind() == reflect.Pointer {
		rt = rt.Elem()
	}
	switch rt.Kind() {
	case reflect.Struct:
		obj, ok := value.(map[string]any)
		if !ok {
			t.Fatalf("%s: expected object, got %T", path, value)
		}
		for i := 0; i < rt.NumField(); i++ {
			field := rt.Field(i)
			if field.PkgPath != "" {
				continue
			}
			tag := field.Tag.Get("json")
			name := strings.Split(tag, ",")[0]
			if name == "" || name == "-" {
				name = field.Name
			}
			fv, ok := obj[name]
			if !ok {
				t.Fatalf("%s: fixture missing JSON field %q", path, name)
			}
			checkStructFields(t, field.Type, fv, path+"."+name)
		}
	case reflect.Slice, reflect.Array:
		arr, ok := value.([]any)
		if !ok {
			t.Fatalf("%s: expected array, got %T", path, value)
		}
		for i, item := range arr {
			checkStructFields(t, rt.Elem(), item, path+"[]")
			_ = i
		}
	case reflect.Map:
		// Dynamic maps (jump percentages) don't have fixed struct keys.
	}
}
