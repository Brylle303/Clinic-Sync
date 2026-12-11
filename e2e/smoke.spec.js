import { test, expect } from '@playwright/test'

test('landing page loads', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle(/ClinicSync/i)
})

test('login page shows sign in', async ({ page }) => {
  await page.goto('/login')
  await expect(page.getByText('Sign in')).toBeVisible()
})

test('unknown route redirects to landing', async ({ page }) => {
  await page.goto('/some-unknown-route')
  await expect(page).toHaveURL(/\/$/)
})
