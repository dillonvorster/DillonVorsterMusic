// Loaded exclusively by the contract suite in its child process.
const original = global.fetch;
global.fetch = async function (input, init) {
  const u = typeof input === "string" ? input : input.url || input.toString();
  if (u.startsWith("https://api.paystack.co/"))
    return original(
      u.replace(
        "https://api.paystack.co",
        process.env.TEST_GATEWAY + "/paystack",
      ),
      init,
    );
  if (u === "https://api.resend.com/emails")
    return original(process.env.TEST_GATEWAY + "/emails", init);
  return original(input, init);
};
