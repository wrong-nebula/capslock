//! Strict zero-dependency RFC 8259 JSON parser and deterministic serializer.

use std::collections::BTreeMap;
use std::fmt::{self, Display, Write as _};

/// Maximum nesting depth accepted by [`parse`] to guard against stack exhaustion.
const MAX_JSON_DEPTH: usize = 64;

/// A dynamically typed JSON value with deterministic (`BTreeMap`) object ordering.
#[derive(Debug, Clone, PartialEq)]
pub enum JsonValue {
    /// JSON `null`.
    Null,
    /// JSON boolean.
    Bool(bool),
    /// JSON finite IEEE-754 number.
    Number(f64),
    /// JSON UTF-8 string.
    String(String),
    /// JSON array.
    Array(Vec<JsonValue>),
    /// JSON object with sorted keys for deterministic output.
    Object(BTreeMap<String, JsonValue>),
}

/// Error returned when parsing malformed JSON input.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParseJsonError {
    message: String,
    offset: usize,
}

impl ParseJsonError {
    fn new(offset: usize, message: impl Into<String>) -> Self {
        Self {
            message: message.into(),
            offset,
        }
    }

    /// Byte offset where parsing failed.
    pub fn offset(&self) -> usize {
        self.offset
    }
}

impl Display for ParseJsonError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "json parse error at byte {}: {}",
            self.offset, self.message
        )
    }
}

impl std::error::Error for ParseJsonError {}

impl JsonValue {
    /// Returns this value as an object map if it is [`JsonValue::Object`].
    pub fn as_object(&self) -> Option<&BTreeMap<String, JsonValue>> {
        match self {
            Self::Object(map) => Some(map),
            _ => None,
        }
    }

    /// Returns this value as a slice if it is [`JsonValue::Array`].
    pub fn as_array(&self) -> Option<&[JsonValue]> {
        match self {
            Self::Array(items) => Some(items),
            _ => None,
        }
    }

    /// Returns this value as a string slice if it is [`JsonValue::String`].
    pub fn as_str(&self) -> Option<&str> {
        match self {
            Self::String(s) => Some(s),
            _ => None,
        }
    }

    /// Returns this value as a `bool` if it is [`JsonValue::Bool`].
    pub fn as_bool(&self) -> Option<bool> {
        match self {
            Self::Bool(b) => Some(*b),
            _ => None,
        }
    }

    /// Returns this value as `f64` if it is [`JsonValue::Number`].
    pub fn as_f64(&self) -> Option<f64> {
        match self {
            Self::Number(n) => Some(*n),
            _ => None,
        }
    }

    /// Returns this value as a truncated `i64` if it is a finite [`JsonValue::Number`].
    #[expect(
        clippy::cast_possible_truncation,
        reason = "JSON integers are parsed as f64 and checked finite"
    )]
    pub fn as_i64(&self) -> Option<i64> {
        match self {
            Self::Number(n) if n.is_finite() => Some(*n as i64),
            _ => None,
        }
    }

    /// Looks up a field by key if this value is an object.
    pub fn field(&self, key: &str) -> Option<&JsonValue> {
        self.as_object()?.get(key)
    }

    /// Looks up a string field by key.
    pub fn str_field(&self, key: &str) -> Option<&str> {
        self.field(key)?.as_str()
    }

    /// Looks up an integer field by key.
    pub fn i64_field(&self, key: &str) -> Option<i64> {
        self.field(key)?.as_i64()
    }

    /// Looks up a floating-point field by key.
    pub fn f64_field(&self, key: &str) -> Option<f64> {
        self.field(key)?.as_f64()
    }

    /// Looks up a boolean field by key.
    pub fn bool_field(&self, key: &str) -> Option<bool> {
        self.field(key)?.as_bool()
    }

    /// Serializes this value into compact, deterministic JSON.
    pub fn to_compact_string(&self) -> String {
        let mut out = String::with_capacity(128);
        self.write_compact(&mut out);
        out
    }

    /// Appends compact JSON representation into `out`.
    pub fn write_compact(&self, out: &mut String) {
        match self {
            Self::Null => out.push_str("null"),
            Self::Bool(true) => out.push_str("true"),
            Self::Bool(false) => out.push_str("false"),
            Self::Number(n) => {
                if !n.is_finite() {
                    out.push_str("null");
                } else if n.fract() == 0.0
                    && *n >= -9_007_199_254_740_992.0
                    && *n <= 9_007_199_254_740_992.0
                {
                    #[expect(
                        clippy::cast_possible_truncation,
                        reason = "checked integral within i64 range"
                    )]
                    let i = *n as i64;
                    let _ = write!(out, "{i}");
                } else {
                    let _ = write!(out, "{n}");
                }
            }
            Self::String(s) => write_escaped_str(out, s),
            Self::Array(items) => {
                out.push('[');
                for (i, item) in items.iter().enumerate() {
                    if i > 0 {
                        out.push(',');
                    }
                    item.write_compact(out);
                }
                out.push(']');
            }
            Self::Object(map) => {
                out.push('{');
                for (i, (k, v)) in map.iter().enumerate() {
                    if i > 0 {
                        out.push(',');
                    }
                    write_escaped_str(out, k);
                    out.push(':');
                    v.write_compact(out);
                }
                out.push('}');
            }
        }
    }
}

/// Appends a JSON-quoted and escaped string into `out` using a zero-copy fast path.
pub fn write_escaped_str(out: &mut String, input: &str) {
    out.push('"');
    if !input.bytes().any(|b| b == b'"' || b == b'\\' || b < 0x20) {
        out.push_str(input);
        out.push('"');
        return;
    }
    for ch in input.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            '\x08' => out.push_str("\\b"),
            '\x0c' => out.push_str("\\f"),
            c if (c as u32) < 0x20 => {
                let _ = write!(out, "\\u{:04x}", c as u32);
            }
            c => out.push(c),
        }
    }
    out.push('"');
}

/// Escapes `input` into a freshly allocated JSON string literal (including quotes).
pub fn quote_str(input: &str) -> String {
    let mut out = String::with_capacity(input.len() + 2);
    write_escaped_str(&mut out, input);
    out
}

/// Parses a UTF-8 JSON document into a [`JsonValue`].
pub fn parse(input: &str) -> Result<JsonValue, ParseJsonError> {
    let mut parser = Parser {
        bytes: input.as_bytes(),
        pos: 0,
    };
    let val = parser.parse_value(0)?;
    parser.skip_ws();
    if parser.pos != parser.bytes.len() {
        return Err(ParseJsonError::new(
            parser.pos,
            "trailing characters after JSON value",
        ));
    }
    Ok(val)
}

struct Parser<'src> {
    bytes: &'src [u8],
    pos: usize,
}

impl Parser<'_> {
    fn skip_ws(&mut self) {
        while let Some(&b) = self.bytes.get(self.pos) {
            if matches!(b, b' ' | b'\t' | b'\n' | b'\r') {
                self.pos += 1;
            } else {
                break;
            }
        }
    }

    fn peek(&self) -> Option<u8> {
        self.bytes.get(self.pos).copied()
    }

    fn parse_value(&mut self, depth: usize) -> Result<JsonValue, ParseJsonError> {
        if depth > MAX_JSON_DEPTH {
            return Err(ParseJsonError::new(
                self.pos,
                "maximum JSON nesting depth exceeded",
            ));
        }
        self.skip_ws();
        match self.peek() {
            Some(b'n') => self.parse_literal(b"null", JsonValue::Null),
            Some(b't') => self.parse_literal(b"true", JsonValue::Bool(true)),
            Some(b'f') => self.parse_literal(b"false", JsonValue::Bool(false)),
            Some(b'"') => Ok(JsonValue::String(self.parse_string()?)),
            Some(b'[') => self.parse_array(depth + 1),
            Some(b'{') => self.parse_object(depth + 1),
            Some(b'-' | b'0'..=b'9') => self.parse_number(),
            Some(other) => Err(ParseJsonError::new(
                self.pos,
                format!("unexpected byte '{}'", other as char),
            )),
            None => Err(ParseJsonError::new(self.pos, "unexpected end of input")),
        }
    }

    fn parse_literal(&mut self, lit: &[u8], val: JsonValue) -> Result<JsonValue, ParseJsonError> {
        if self.bytes.get(self.pos..self.pos + lit.len()) == Some(lit) {
            self.pos += lit.len();
            Ok(val)
        } else {
            Err(ParseJsonError::new(self.pos, "invalid literal"))
        }
    }

    fn parse_string(&mut self) -> Result<String, ParseJsonError> {
        if self.peek() != Some(b'"') {
            return Err(ParseJsonError::new(self.pos, "expected opening quote"));
        }
        self.pos += 1;
        let start = self.pos;
        let mut out = String::new();
        let mut slice_start = start;

        while let Some(&b) = self.bytes.get(self.pos) {
            if b == b'"' {
                if slice_start < self.pos {
                    let chunk = std::str::from_utf8(&self.bytes[slice_start..self.pos])
                        .map_err(|_| ParseJsonError::new(slice_start, "invalid utf-8"))?;
                    out.push_str(chunk);
                }
                self.pos += 1;
                return Ok(out);
            }
            if b < 0x20 {
                return Err(ParseJsonError::new(
                    self.pos,
                    "unescaped control character in string",
                ));
            }
            if b == b'\\' {
                if slice_start < self.pos {
                    let chunk = std::str::from_utf8(&self.bytes[slice_start..self.pos])
                        .map_err(|_| ParseJsonError::new(slice_start, "invalid utf-8"))?;
                    out.push_str(chunk);
                }
                self.pos += 1;
                let esc = self
                    .peek()
                    .ok_or_else(|| ParseJsonError::new(self.pos, "unterminated escape"))?;
                self.pos += 1;
                match esc {
                    b'"' => out.push('"'),
                    b'\\' => out.push('\\'),
                    b'/' => out.push('/'),
                    b'b' => out.push('\x08'),
                    b'f' => out.push('\x0c'),
                    b'n' => out.push('\n'),
                    b'r' => out.push('\r'),
                    b't' => out.push('\t'),
                    b'u' => {
                        let code = self.parse_hex4()?;
                        if (0xD800..=0xDBFF).contains(&code) {
                            if self.bytes.get(self.pos..self.pos + 2) != Some(b"\\u") {
                                return Err(ParseJsonError::new(
                                    self.pos,
                                    "expected low surrogate",
                                ));
                            }
                            self.pos += 2;
                            let low = self.parse_hex4()?;
                            if !(0xDC00..=0xDFFF).contains(&low) {
                                return Err(ParseJsonError::new(self.pos, "invalid low surrogate"));
                            }
                            let combined = 0x1_0000
                                + (((u32::from(code) - 0xD800) << 10) | (u32::from(low) - 0xDC00));
                            let ch = char::from_u32(combined).ok_or_else(|| {
                                ParseJsonError::new(self.pos, "invalid unicode scalar")
                            })?;
                            out.push(ch);
                        } else {
                            let ch = char::from_u32(u32::from(code)).ok_or_else(|| {
                                ParseJsonError::new(self.pos, "invalid unicode scalar")
                            })?;
                            out.push(ch);
                        }
                    }
                    _ => return Err(ParseJsonError::new(self.pos - 1, "invalid escape sequence")),
                }
                slice_start = self.pos;
            } else {
                self.pos += 1;
            }
        }
        Err(ParseJsonError::new(self.pos, "unterminated string"))
    }

    fn parse_hex4(&mut self) -> Result<u16, ParseJsonError> {
        let slice = self
            .bytes
            .get(self.pos..self.pos + 4)
            .ok_or_else(|| ParseJsonError::new(self.pos, "incomplete \\u escape"))?;
        let text = std::str::from_utf8(slice)
            .map_err(|_| ParseJsonError::new(self.pos, "invalid hex escape"))?;
        let val = u16::from_str_radix(text, 16)
            .map_err(|_| ParseJsonError::new(self.pos, "invalid hex digits"))?;
        self.pos += 4;
        Ok(val)
    }

    fn parse_number(&mut self) -> Result<JsonValue, ParseJsonError> {
        let start = self.pos;
        if self.peek() == Some(b'-') {
            self.pos += 1;
        }
        match self.peek() {
            Some(b'0') => self.pos += 1,
            Some(b'1'..=b'9') => {
                while matches!(self.peek(), Some(b'0'..=b'9')) {
                    self.pos += 1;
                }
            }
            _ => return Err(ParseJsonError::new(self.pos, "expected digit in number")),
        }
        if self.peek() == Some(b'.') {
            self.pos += 1;
            if !matches!(self.peek(), Some(b'0'..=b'9')) {
                return Err(ParseJsonError::new(
                    self.pos,
                    "expected digit after decimal point",
                ));
            }
            while matches!(self.peek(), Some(b'0'..=b'9')) {
                self.pos += 1;
            }
        }
        if matches!(self.peek(), Some(b'e' | b'E')) {
            self.pos += 1;
            if matches!(self.peek(), Some(b'+' | b'-')) {
                self.pos += 1;
            }
            if !matches!(self.peek(), Some(b'0'..=b'9')) {
                return Err(ParseJsonError::new(self.pos, "expected digit in exponent"));
            }
            while matches!(self.peek(), Some(b'0'..=b'9')) {
                self.pos += 1;
            }
        }
        let text = std::str::from_utf8(&self.bytes[start..self.pos])
            .map_err(|_| ParseJsonError::new(start, "invalid number utf-8"))?;
        let n: f64 = text
            .parse()
            .map_err(|_| ParseJsonError::new(start, "failed to parse number"))?;
        if !n.is_finite() {
            return Err(ParseJsonError::new(start, "non-finite number"));
        }
        Ok(JsonValue::Number(n))
    }

    fn parse_array(&mut self, depth: usize) -> Result<JsonValue, ParseJsonError> {
        self.pos += 1; // skip '['
        let mut items = Vec::new();
        self.skip_ws();
        if self.peek() == Some(b']') {
            self.pos += 1;
            return Ok(JsonValue::Array(items));
        }
        loop {
            items.push(self.parse_value(depth)?);
            self.skip_ws();
            match self.peek() {
                Some(b',') => self.pos += 1,
                Some(b']') => {
                    self.pos += 1;
                    return Ok(JsonValue::Array(items));
                }
                _ => {
                    return Err(ParseJsonError::new(
                        self.pos,
                        "expected ',' or ']' in array",
                    ));
                }
            }
        }
    }

    fn parse_object(&mut self, depth: usize) -> Result<JsonValue, ParseJsonError> {
        self.pos += 1; // skip '{'
        let mut map = BTreeMap::new();
        self.skip_ws();
        if self.peek() == Some(b'}') {
            self.pos += 1;
            return Ok(JsonValue::Object(map));
        }
        loop {
            self.skip_ws();
            let key = self.parse_string()?;
            self.skip_ws();
            if self.peek() != Some(b':') {
                return Err(ParseJsonError::new(
                    self.pos,
                    "expected ':' after object key",
                ));
            }
            self.pos += 1;
            let val = self.parse_value(depth)?;
            map.insert(key, val);
            self.skip_ws();
            match self.peek() {
                Some(b',') => self.pos += 1,
                Some(b'}') => {
                    self.pos += 1;
                    return Ok(JsonValue::Object(map));
                }
                _ => {
                    return Err(ParseJsonError::new(
                        self.pos,
                        "expected ',' or '}' in object",
                    ));
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trip_object() {
        let raw = r#"{"ok":true,"score":42,"speed":98.5,"nested":["a","b\"c",null]}"#;
        let parsed = parse(raw).expect("valid JSON");
        assert_eq!(parsed.bool_field("ok"), Some(true));
        assert_eq!(parsed.i64_field("score"), Some(42));
        let reencoded = parsed.to_compact_string();
        assert_eq!(parse(&reencoded).expect("re-parse"), parsed);
    }

    #[test]
    fn rejects_excessive_nesting() {
        let deep = "[".repeat(80) + &"]".repeat(80);
        assert!(parse(&deep).is_err());
    }
}
