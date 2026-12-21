/**
 * Steps of the first-visit guided tour, in order.
 *
 * Each `target` matches an element marked with `data-tour="<target>"`
 * somewhere in the app. If the same target exists twice (e.g. the desktop
 * sidebar and the phone menu drawer), the tour highlights whichever one is
 * visible. If a target can't be found, the bubble is shown centred instead.
 *
 * - `nav: true`  — the target lives in the sidebar; on phones the tour opens
 *                  the menu drawer so it can be seen.
 * - `only`       — show the step only to admins or only to staff.
 * - `fallback`   — target to use instead when `target` isn't on the page.
 * - `skipIfInstalled` — leave the step out inside the installed app.
 */
export interface TourStep {
  target: string;
  title: string;
  text: string;
  nav?: boolean;
  only?: 'admin' | 'staff';
  fallback?: string;
  skipIfInstalled?: boolean;
}

export const TOUR_STEPS: TourStep[] = [
  {
    target: 'welcome',
    title: 'Your daily snapshot',
    text: "This is your home page. Everything below updates live as sales and stock change, so it's the best place to start each day.",
  },
  {
    target: 'stats',
    title: 'Key numbers at a glance',
    text: 'Units in stock, items out with customers and money still owed. Admins also see total sales here.',
  },
  {
    target: 'add-sale',
    title: 'Record a sale',
    text: 'Tap Add Sale when a customer buys or takes an item. Pick the unit, enter the customer and how much they paid. Part payments are fine.',
  },
  {
    target: 'add-stock',
    title: 'Add new stock',
    text: 'Use Add Stock when new units arrive. Add one item or a whole batch at once, each with its serial number or IMEI.',
  },
  {
    target: 'search',
    title: 'Find anything fast',
    text: 'Type a product name, serial number, IMEI or customer name and press Enter to jump straight to it in Inventory.',
  },
  {
    target: 'recent-activity',
    title: 'Recent activity',
    text: 'The latest sales, releases and returns, with how much has been paid so far against each.',
  },
  {
    target: 'low-stock',
    title: 'Low stock alerts',
    text: 'Products that are running low show up here, so you know what to reorder before it sells out.',
  },
  {
    target: 'sales-chart',
    title: 'Sales trends',
    text: 'See how sales are moving over time. Use the dropdown to switch between daily, weekly, monthly and yearly.',
  },
  {
    target: 'nav-inventory',
    nav: true,
    title: 'Inventory',
    text: 'Every unit you have ever stocked. From here you can also record sales, take payments, edit items and mark returns.',
  },
  {
    target: 'nav-stock',
    nav: true,
    title: 'Stock',
    text: 'What is available to sell right now, grouped by product and condition.',
  },
  {
    target: 'nav-outstanding',
    nav: true,
    title: 'Outstanding balances',
    text: 'Items out with customers who still owe money. Record payments here as they come in. The red badge shows how many are open.',
  },
  {
    target: 'nav-transactions',
    nav: true,
    only: 'admin',
    title: 'Transactions',
    text: 'The full history of every sale, release and return, with running balances. You can export it to Excel.',
  },
  {
    target: 'nav-category',
    nav: true,
    only: 'admin',
    title: 'Categories & brands',
    text: 'Manage the categories, brands and product names you pick from when adding stock.',
  },
  {
    target: 'nav-notifications',
    nav: true,
    title: 'Messages & WhatsApp',
    text: 'Message customers on WhatsApp, for example to remind them of a balance, and read updates from the team.',
  },
  {
    target: 'nav-settings',
    nav: true,
    title: 'Settings',
    text: 'Update your profile and password. Admins also manage store details and staff accounts here.',
  },
  {
    target: 'theme',
    title: 'Light or dark',
    text: 'Switch between light and dark mode. Your choice is remembered on this device.',
  },
  {
    target: 'notifications-bell',
    title: 'Alerts',
    text: 'New messages appear here with a red count. Tap the bell for a quick preview.',
  },
  {
    target: 'install-app',
    fallback: 'profile-menu',
    skipIfInstalled: true,
    title: 'Install the app',
    text: 'Put Shiffy on your home screen or desktop so it opens like an app, with no link to paste. You can also find Install app in your profile menu (your picture, top right) at any time.',
  },
  {
    target: 'tour-help',
    title: 'Take the tour again',
    text: "Tap this ? button any time to replay the tour. That's it, you're ready to go!",
  },
];
