<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:sm="http://www.sitemaps.org/schemas/sitemap/0.9">
  <xsl:output method="html" encoding="UTF-8"/>
  <xsl:template match="/">
    <html>
      <head>
        <title>Colibri — Sitemap</title>
        <style>
          body { font-family: sans-serif; margin: 2rem; color: #222; }
          h1 { color: #1976d2; }
          table { border-collapse: collapse; width: 100%; max-width: 900px; }
          th, td { border: 1px solid #ddd; padding: 8px 12px; text-align: left; }
          th { background: #1976d2; color: #fff; }
          tr:nth-child(even) { background: #f5f8fc; }
          a { color: #1976d2; }
        </style>
      </head>
      <body>
        <h1>Colibri — Sitemap</h1>
        <p><xsl:value-of select="count(sm:urlset/sm:url)"/> pages</p>
        <table>
          <tr><th>Page</th><th>Fréquence</th><th>Priorité</th></tr>
          <xsl:for-each select="sm:urlset/sm:url">
            <tr>
              <td><a href="{sm:loc}"><xsl:value-of select="sm:loc"/></a></td>
              <td><xsl:value-of select="sm:changefreq"/></td>
              <td><xsl:value-of select="sm:priority"/></td>
            </tr>
          </xsl:for-each>
        </table>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
