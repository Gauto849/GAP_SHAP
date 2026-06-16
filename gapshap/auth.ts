// auth.ts
import NextAuth from "next-auth"
import GitHub from "next-auth/providers/github"
import Google from "next-auth/providers/google"
import mongoose from "mongoose"

// 1. Import your Mongoose model and connection function 
// Adjust these relative paths based on your Next.js directory structure
import connectDb from './app/db'
import User from './app/models/User'


export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
    }),
    GitHub({
      clientId: process.env.AUTH_GITHUB_ID,
      clientSecret: process.env.AUTH_GITHUB_SECRET,
    }),
  ],
  callbacks: {
    // 2. THE SIGN-IN INTERCEPTOR
    async signIn({ user, account, profile }) {
      if (!user.email || !user.name) {
        return false; // Reject sign-in if email or name is missing
      }

      try {
        // Ensure MongoDB is connected
        await connectDb();

        // Check if this Gmail/GitHub email already exists in our collection
        const existingUser = await User.findOne({ email: user.email });

        if (!existingUser) {
          // If they are brand new, register them into the database!
          await User.create({
            email: user.email,
            username: user.name,
            image: user.image || "",
            status: "Hey there! I am using Gapshap."
          });
          console.log(`🆕 Successfully synchronized new user to MongoDB: ${user.email}`);
        } else {
          console.log(`🔑 Existing user logged in, skipped DB creation: ${user.email}`);
        }

        return true; // Allow the sign-in process to finish completely
      } catch (error) {
        console.error("❌ Error syncing user to MongoDB during sign-in:", error);
        return false; // Abort login if database operation fails
      }
    },

    // 3. Inject the real MongoDB _id into the JWT token
    async jwt({ token, user }) {
      if (user) {
        try {
          await connectDb();
          const dbUser = await User.findOne({ email: user.email });
          if (dbUser) {
            token.id = dbUser._id.toString(); // Map token.id to MongoDB ObjectId string
          }
        } catch (err) {
          token.id = user.id; // Fallback to NextAuth default ID if DB check fails
        }
      }
      return token;
    },

    // 4. Pass that MongoDB _id down to the client-side session context
    session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.id;
      }
      return session;
    },
  },
});