# Website rules

Rules for my personal website and the CV it links to. Anyone working on the site, including Claude, must follow them. Add new rules to the list as they come up.

1. **No phone number.** Never put my phone number on the website or on the public CV that the website links to.
2. **Nothing private.** Keep it public, but make sure nothing private goes on it.
3. **Structured data.** The site must carry Google's ProfilePage structured data: a JSON-LD block whose required `mainEntity` is a Person with my `name`, plus the recommended `image`, `description`, `sameAs` (public profiles such as ORCID, LinkedIn, GitHub), `dateCreated` and `dateModified`. Use only public facts from my CV, never a phone number or anything private. Reference: https://developers.google.com/search/docs/appearance/structured-data/profile-page
