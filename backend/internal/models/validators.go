package models

import "regexp"

var slugRe = regexp.MustCompile(`^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$`)

// ValidSlug returns true if s is a valid URL slug: lowercase letters, digits,
// hyphens; must start and end with a letter or digit.
func ValidSlug(s string) bool {
	return len(s) <= 50 && slugRe.MatchString(s)
}
