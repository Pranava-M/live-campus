import { expect, test, type Page } from "@playwright/test";

/*
 * One story through the whole app, in order, against the real backend.
 * Crowd numbers come from the camera count API, the same call the camera counter program makes.
 * The backend runs with the dev profile, so emails are not sent: the "Open ... link" buttons
 * read the link from the development outbox instead.
 */

const admin = { name: "Demo Admin", roll: "CB.EN.U4ECE24016", email: "livecampus.demo@gmail.com", password: "demo-pass-123" };
const student = { name: "Demo Student", roll: "CB.EN.U4CSE24001", email: "livecampus.student@gmail.com", password: "student-pass-1" };

// A 2x2 PNG, built here so the test needs no files on disk.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGPQj/6vH/2fAUIBACfKBiVhTipvAAAAAElFTkSuQmCC",
  "base64",
);

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/screens/${name}.png`, fullPage: true });

async function signUpAndVerify(page: Page, who: typeof admin) {
  await page.goto("/register");
  await page.getByLabel("Full name").fill(who.name);
  await page.getByLabel("Roll number").fill(who.roll);
  await page.getByLabel("College email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(who.password);
  await page.getByRole("button", { name: "Create Account" }).click();

  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(page.getByText(who.email)).toBeVisible();
  await page.getByRole("button", { name: "Open verification link" }).click();

  await expect(page.getByRole("heading", { name: "You're verified" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Right now on campus" })).toBeVisible();
}

async function openAccountMenu(page: Page) {
  await page.locator('aside [aria-haspopup="menu"]').click();
  await expect(page.getByRole("menu", { name: "Account" })).toBeVisible();
}

async function logOut(page: Page) {
  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
}

test.describe.configure({ mode: "serial" });

let driverUrl = "";

test("first account signs up with a demo Gmail, verifies and becomes admin", async ({ page }) => {
  await page.goto("/login");
  await shot(page, "01-sign-in");
  await signUpAndVerify(page, admin);
  await shot(page, "02-home-empty");

  // Nothing is invented: a fresh install has no places.
  await expect(page.getByText("No places yet")).toBeVisible();
  await expect(page.locator("aside").getByRole("link", { name: "Admin" })).toBeVisible();
});

test("admin adds a camera place and the live view shows the camera's count", async ({ page, request }) => {
  await page.goto("/login");
  await page.getByLabel("Username").fill(admin.roll.toLowerCase());
  await page.getByLabel("Password", { exact: true }).fill(admin.password);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page.getByRole("heading", { name: "Right now on campus" })).toBeVisible();

  await page.goto("/admin");
  await page.getByRole("button", { name: "Add a place" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name", { exact: true }).fill("Main mess");
  await dialog.getByLabel("Type").selectOption("MESS");
  await dialog.getByLabel("Where is it?").fill("Block A, ground floor");
  await dialog.getByLabel("Seats").fill("40");
  await dialog.getByRole("button", { name: "Add place and get camera key" }).click();

  // The key is shown once, right after the place is created.
  const keyDialog = page.getByRole("dialog", { name: "Camera key for Main mess" });
  const keyBox = keyDialog.getByLabel("Camera key");
  await expect(keyBox).toContainText("lc_cam_");
  const cameraKey = (await keyBox.innerText()).trim();
  await shot(page, "03-camera-key");
  await keyDialog.getByRole("button", { name: "Close" }).click();
  await expect(page.getByText("Camera not reporting")).toBeVisible();

  // Before the camera reports, there is no number at all.
  await page.goto("/");
  const tile = page.getByRole("listitem").filter({ hasText: "Main mess" });
  await expect(tile.getByText("No camera data")).toBeVisible();

  // What the camera counter program sends.
  const res = await request.post("/api/camera/count", { headers: { "X-Camera-Key": cameraKey }, data: { people: 18 } });
  expect(res.ok()).toBeTruthy();
  const bad = await request.post("/api/camera/count", { headers: { "X-Camera-Key": "lc_cam_wrong" }, data: { people: 99 } });
  expect(bad.status()).toBe(401);

  // The open page updates by itself over the WebSocket.
  await expect(tile.getByText("18", { exact: true })).toBeVisible();
  await expect(tile.getByText("people here")).toBeVisible();
  await expect(tile.getByText("45% of 40 seats")).toBeVisible();
  await expect(tile.getByText(/Camera count, just now/)).toBeVisible();
  await expect(page.getByText(/Campus cameras count 18 people across 1 place/)).toBeVisible();
  await shot(page, "04-camera-count");

  await request.post("/api/camera/count", { headers: { "X-Camera-Key": cameraKey }, data: { people: 37 } });
  await expect(tile.getByText("37", { exact: true })).toBeVisible();
  await expect(tile.getByText("Busy")).toBeVisible();
});

test("a camera counter with the setup token creates its own place", async ({ page, request }) => {
  await page.goto("/login");
  await page.getByLabel("Username").fill(admin.email);
  await page.getByLabel("Password", { exact: true }).fill(admin.password);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page.getByRole("heading", { name: "Right now on campus" })).toBeVisible();

  await page.goto("/admin");
  await page.getByRole("button", { name: "Show setup token" }).click();
  const tokenBox = page.getByLabel("Camera setup token");
  await expect(tokenBox).toContainText("lc_agent_");
  const token = (await tokenBox.innerText()).trim();
  await shot(page, "04b-setup-token");

  // What the camera counter does on start for a camera that only has a name and stream address.
  const reg = await request.post("/api/camera/register", {
    headers: { "X-Agent-Token": token },
    data: { name: "Central library", type: "LIBRARY", capacity: 100, location: "Library block" },
  });
  expect(reg.ok()).toBeTruthy();
  const { cameraKey, created } = await reg.json();
  expect(created).toBe(true);
  const refused = await request.post("/api/camera/register", { headers: { "X-Agent-Token": "wrong" }, data: { name: "X" } });
  expect(refused.status()).toBe(401);

  await page.goto("/");
  const tile = page.getByRole("listitem").filter({ hasText: "Central library" });
  await expect(tile.getByText("No camera data")).toBeVisible();
  await request.post("/api/camera/count", { headers: { "X-Camera-Key": cameraKey }, data: { people: 12 } });
  await expect(tile.getByText("12", { exact: true })).toBeVisible();
  await expect(tile.getByText("12% of 100 seats")).toBeVisible();
});

test("account menu switches the theme and it is remembered", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Username").fill(admin.email);
  await page.getByLabel("Password", { exact: true }).fill(admin.password);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page.getByRole("heading", { name: "Right now on campus" })).toBeVisible();

  await openAccountMenu(page);
  const menu = page.getByRole("menu", { name: "Account" });
  await expect(menu.getByText(admin.email)).toBeVisible();
  await expect(menu.getByText(admin.roll)).toBeVisible();
  await menu.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await shot(page, "05-account-menu-dark");

  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.goto("/settings?tab=appearance");
  await page.getByRole("radio", { name: /Light/ }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

test("admin posts lost and found with a photo, an event and a shuttle", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Username").fill(admin.roll);
  await page.getByLabel("Password", { exact: true }).fill(admin.password);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page.getByRole("heading", { name: "Right now on campus" })).toBeVisible();

  // Lost and found with a photo
  await page.goto("/lost-found");
  await page.getByRole("button", { name: "Post an item" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator('input[type="file"]').setInputFiles({ name: "calculator.png", mimeType: "image/png", buffer: PNG });
  await dialog.getByLabel("What is it?").fill("Black scientific calculator");
  await dialog.getByLabel("Where was it found or lost?").fill("Library, second floor");
  await dialog.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page.getByText("Posted. Students can see it now.")).toBeVisible();
  const card = page.getByRole("listitem").filter({ hasText: "Black scientific calculator" });
  await expect(card.locator("img")).toBeVisible();
  await expect(card.getByText("Collect from the admin office")).toBeVisible();
  await shot(page, "06-lost-and-found");

  // Event
  await page.goto("/admin?tab=events");
  await page.getByRole("button", { name: "Add an event" }).click();
  await page.getByRole("dialog").getByLabel("Title").fill("Hack Night");
  await page.getByRole("dialog").getByLabel("Where?").fill("Main auditorium");
  await page.getByRole("dialog").getByRole("button", { name: "Add event" }).click();
  await expect(page.getByText("Event added.")).toBeVisible();
  await page.goto("/events");
  await expect(page.getByRole("heading", { name: "Hack Night" })).toBeVisible();
  await shot(page, "07-events");

  // Shuttle and its driver link
  await page.goto("/admin?tab=shuttles");
  await page.getByRole("button", { name: "Add a shuttle" }).click();
  await page.getByRole("dialog").getByLabel("Name", { exact: true }).fill("Bus 1");
  await page.getByRole("dialog").getByLabel("Route").fill("Main gate, Hostels, Academic block");
  await page.getByRole("dialog").getByRole("button", { name: "Save shuttle" }).click();
  await expect(page.getByText(/Shuttle added/)).toBeVisible();
  await page.getByRole("button", { name: "Driver link" }).click();
  driverUrl = (await page.getByRole("dialog").locator("p", { hasText: "/drive/" }).innerText()).trim();
  expect(driverUrl).toMatch(/\/drive\/[\w-]+$/);
  await shot(page, "08-driver-link");
});

test("driver shares location and students see the bus", async ({ browser }) => {
  expect(driverUrl).not.toBe("");
  // The driver's phone: location permission granted, at a fixed test position.
  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    permissions: ["geolocation"],
    geolocation: { latitude: 10.9027, longitude: 76.9006, accuracy: 10 },
  });
  const driver = await phone.newPage();
  await driver.goto(driverUrl);
  await expect(driver.getByRole("heading", { name: "Bus 1" })).toBeVisible();
  await driver.getByRole("button", { name: "Start sharing location" }).click();
  await expect(driver.getByText(/Sharing\. Last sent/)).toBeVisible();
  await driver.screenshot({ path: "test-results/screens/09-driver-phone.png" });

  // Anyone, signed in or not, sees it on the shuttle page.
  const viewer = await browser.newPage();
  await viewer.goto("http://localhost:5180/shuttle");
  await expect(viewer.getByText(/Running, updated/)).toBeVisible();
  await expect(viewer.locator(".bus-pin")).toBeVisible();
  await viewer.screenshot({ path: "test-results/screens/10-shuttle-map.png", fullPage: true });

  await driver.getByRole("button", { name: "Stop sharing" }).click();
  await expect(viewer.getByText("Not sharing location")).toBeVisible();
  await phone.close();
  await viewer.close();
});

test("a student can browse but not post, and can reset a forgotten password", async ({ page }) => {
  await signUpAndVerify(page, student);
  await expect(page.locator("aside").getByRole("link", { name: "Admin" })).toHaveCount(0);

  await page.goto("/lost-found");
  await expect(page.getByText("Black scientific calculator")).toBeVisible();
  await expect(page.getByRole("button", { name: "Post an item" })).toHaveCount(0);

  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Right now on campus" })).toBeVisible();

  await logOut(page);
  await page.getByRole("link", { name: "Forgot password?" }).click();
  // Wait for the new page: React Router 7 renders navigations as transitions, and the sign-in page
  // has a "Username" field too, so filling straight away can type into the page that is leaving.
  await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
  await page.getByLabel("Username").fill(student.roll);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.getByRole("button", { name: "Open reset link" }).click();
  await page.getByLabel("New password").fill("brand-new-pass-9");
  await page.getByLabel("Type it again").fill("brand-new-pass-9");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByRole("heading", { name: "Right now on campus" })).toBeVisible();

  await logOut(page);
  await page.getByLabel("Username").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(student.password);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page.getByText("Incorrect username or password")).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill("brand-new-pass-9");
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page.getByRole("heading", { name: "Right now on campus" })).toBeVisible();
  await shot(page, "11-student-home");
});
